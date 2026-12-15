package com.sprout.backend.service;

import com.sprout.backend.entity.JournalImage;
import com.sprout.backend.entity.User;
import com.sprout.backend.exception.ApiException;
import com.sprout.backend.repository.JournalEntryRepository;
import com.sprout.backend.repository.JournalImageRepository;
import com.sprout.backend.repository.UserRepository;
import com.sprout.backend.security.UserPrincipal;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class JournalImageAccessTest {
    private final JournalImageRepository images = mock(JournalImageRepository.class);
    private final JournalImageStorage storage = mock(JournalImageStorage.class);
    private final JournalService journal = new JournalService(mock(JournalEntryRepository.class), images, storage,
            mock(UserRepository.class));
    private final UserPrincipal owner = new UserPrincipal(User.builder().id(42L).build());

    @Test
    void checksOwnershipBeforeFetchingStorageObjects() throws Exception {
        byte[] image = {1, 2, 3};
        when(images.findByIdAndJournalEntryUserId(9L, 42L)).thenReturn(Optional.empty());
        assertThatThrownBy(() -> journal.loadImageFile(owner, 9L))
                .isInstanceOf(ApiException.class).hasMessage("Image not found");
        verifyNoInteractions(storage);

        when(images.findByIdAndJournalEntryUserId(9L, 42L)).thenReturn(Optional.of(JournalImage.builder()
                .storedFileName("supabase/photo.png").contentType("image/png").build()));
        when(storage.download(42L, "photo.png")).thenReturn(image);
        try (var stream = journal.loadImageFile(owner, 9L).resource().getInputStream()) {
            assertThat(stream.readAllBytes()).isEqualTo(image);
        }
    }

    @Test
    void stillReadsPreviouslyUploadedLocalImages() throws Exception {
        Path root = Files.createTempDirectory("journal-storage-test");
        Path directory = root.resolve("journal").resolve("42");
        Path image = directory.resolve("old.png");
        try {
            Files.createDirectories(directory);
            Files.write(image, new byte[] {1, 2, 3});
            ReflectionTestUtils.setField(journal, "uploadsDir", root.toString());
            when(images.findByIdAndJournalEntryUserId(9L, 42L)).thenReturn(Optional.of(JournalImage.builder()
                    .storedFileName("old.png").contentType("image/png").build()));

            assertThat(journal.loadImageFile(owner, 9L).resource().getFile().toPath()).isEqualTo(image);
            verifyNoInteractions(storage);
        } finally {
            Files.deleteIfExists(image);
            Files.deleteIfExists(directory);
            Files.deleteIfExists(directory.getParent());
            Files.deleteIfExists(root);
        }
    }
}
