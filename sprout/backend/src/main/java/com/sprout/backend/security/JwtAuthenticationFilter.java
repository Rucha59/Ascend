package com.sprout.backend.security;

import com.sprout.backend.repository.UserRepository;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    public static final String VERIFIED_TOKEN_ATTRIBUTE = "com.sprout.backend.verifiedAscendToken";

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final TokenRevocationStore revocations;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        return "POST".equals(request.getMethod())
                && ("/api/auth/register-oauth".equals(path) || "/api/auth/supabase".equals(path));
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        String authHeader = request.getHeader("Authorization");

        if (authHeader == null || !authHeader.startsWith("Bearer ")
                || SecurityContextHolder.getContext().getAuthentication() != null) {
            filterChain.doFilter(request, response);
            return;
        }

        JwtService.VerifiedToken token;
        try {
            token = jwtService.verify(authHeader.substring(7));
        } catch (JwtException | IllegalArgumentException ignored) {
            // Supabase tokens are accepted only by the sign-in exchange controller.
            filterChain.doFilter(request, response);
            return;
        }

        if (revocations.isRevoked(token.id())) {
            filterChain.doFilter(request, response);
            return;
        }

        userRepository.findById(token.userId()).ifPresent(user -> {
            UserPrincipal principal = new UserPrincipal(user);
            var authToken = UsernamePasswordAuthenticationToken.authenticated(
                    principal, null, principal.getAuthorities());
            authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
            SecurityContextHolder.getContext().setAuthentication(authToken);
            request.setAttribute(VERIFIED_TOKEN_ATTRIBUTE, token);
        });
        filterChain.doFilter(request, response);
    }
}
