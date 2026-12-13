package com.sprout.backend.service;

import com.sprout.backend.exception.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.test.web.client.MockRestServiceServer;
import org.springframework.web.client.RestClient;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.content;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.header;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.method;
import static org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo;
import static org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess;

class JournalImageStorageTest {
    private static final String BASE = "https://storage.invalid/storage/v1";
    private final RestClient.Builder client = RestClient.builder().baseUrl(BASE);
    private final MockRestServiceServer server = MockRestServiceServer.bindTo(client).build();
    private final JournalImageStorage storage = new JournalImageStorage(client.build(), "journal-images");

    @Test
    void usesPrivateStorageAndOwnerScopedObjectPaths() {
        byte[] image = {1, 2, 3};
        server.expect(requestTo(BASE + "/bucket/journal-images"))
                .andExpect(method(HttpMethod.GET))
                .andRespond(withSuccess("{\"public\":false}", MediaType.APPLICATION_JSON));
        server.expect(requestTo(BASE + "/object/journal-images/42/photo.png"))
                .andExpect(method(HttpMethod.POST)).andExpect(header("x-upsert", "false"))
                .andExpect(content().bytes(image))
                .andRespond(withSuccess());
        server.expect(requestTo(BASE + "/object/authenticated/journal-images/42/photo.png"))
                .andExpect(method(HttpMethod.GET)).andRespond(withSuccess(image, MediaType.IMAGE_PNG));
        server.expect(requestTo(BASE + "/object/journal-images"))
                .andExpect(method(HttpMethod.DELETE))
                .andExpect(content().json("{\"prefixes\":[\"42/photo.png\"]}"))
                .andRespond(withSuccess());

        storage.upload(42L, "photo.png", "image/png", image);
        assertThat(storage.download(42L, "photo.png")).isEqualTo(image);
        storage.delete(42L, List.of("photo.png"));
        server.verify();
    }

    @Test
    void refusesUploadsToAPublicBucket() {
        server.expect(requestTo(BASE + "/bucket/journal-images"))
                .andRespond(withSuccess("{\"public\":true}", MediaType.APPLICATION_JSON));

        assertThatThrownBy(() -> storage.upload(42L, "photo.png", "image/png", new byte[] {1}))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("must be private");
        server.verify();
    }
}
