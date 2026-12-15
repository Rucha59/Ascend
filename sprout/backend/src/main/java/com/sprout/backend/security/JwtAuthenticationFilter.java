package com.sprout.backend.security;

import com.sprout.backend.repository.UserRepository;
import io.jsonwebtoken.JwtException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.server.PathContainer;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.pattern.PathPattern;
import org.springframework.web.util.pattern.PathPatternParser;

import java.io.IOException;

@Component
@RequiredArgsConstructor
public class JwtAuthenticationFilter extends OncePerRequestFilter {

    public static final String VERIFIED_TOKEN_ATTRIBUTE = "com.sprout.backend.verifiedAscendToken";
    private static final PathPattern DELETE_ACCOUNT = PathPatternParser.defaultInstance.parse("/api/users/me");

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final TokenRevocationStore revocations;
    private final ApiRateLimits rateLimits;

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return "OPTIONS".equals(request.getMethod());
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain)
            throws ServletException, IOException {

        PathContainer path = ApiRateLimits.path(request);
        long retryAfter = rateLimits.beforeAuthentication(request, path);
        if (retryAfter > 0) {
            ApiRateLimits.reject(response, retryAfter);
            return;
        }
        if (ApiRateLimits.isSignIn(request.getMethod(), path)) {
            filterChain.doFilter(request, response);
            return;
        }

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

        retryAfter = rateLimits.afterAuthentication(token.userId(), request.getMethod(), path);
        if (retryAfter > 0) {
            ApiRateLimits.reject(response, retryAfter);
            return;
        }

        userRepository.findById(token.userId())
                .filter(user -> !user.isDeletionPending() ||
                        ("DELETE".equals(request.getMethod()) && DELETE_ACCOUNT.matches(path)))
                .ifPresent(user -> {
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
