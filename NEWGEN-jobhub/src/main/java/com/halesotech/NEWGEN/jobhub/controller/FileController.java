package com.halesotech.NEWGEN.jobhub.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.UUID;

@RestController
@RequestMapping("/api/files")
public class FileController {

    private final Path uploadRoot;

    public FileController(@Value("${file.storage.dir:./private-uploads}") String fileStorageDir) {
        this.uploadRoot = Paths.get(fileStorageDir).toAbsolutePath().normalize();
    }

    @PostMapping("/upload")
    public ResponseEntity<String> uploadResume(@RequestParam("file") MultipartFile file) {
        if (file.isEmpty()) {
            return ResponseEntity.badRequest().body("Please select a file to upload.");
        }

        String contentType = file.getContentType();
        if (contentType == null || (!contentType.equals("application/pdf") &&
                !contentType.equals("application/vnd.openxmlformats-officedocument.wordprocessingml.document"))) {
            return ResponseEntity.badRequest().body("Only PDF and DOCX files are allowed.");
        }

        try {
            Files.createDirectories(uploadRoot);
            String originalFileName = file.getOriginalFilename();
            String fileExtension = (originalFileName != null && originalFileName.contains("."))
                    ? originalFileName.substring(originalFileName.lastIndexOf("."))
                    : ".pdf";
            String safeExtension = fileExtension.equalsIgnoreCase(".docx") ? ".docx" : ".pdf";
            String newFileName = UUID.randomUUID() + safeExtension;

            Path path = uploadRoot.resolve(newFileName).normalize();
            if (!path.startsWith(uploadRoot)) {
                return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Invalid file path.");
            }
            Files.write(path, file.getBytes());
            return ResponseEntity.ok(newFileName);

        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Could not upload the file: " + e.getMessage());
        }
    }

    @GetMapping("/download/{fileName}")
    public ResponseEntity<byte[]> downloadFile(@PathVariable String fileName) {
        try {
            String cleanName = Paths.get(fileName).getFileName().toString();
            Path path = uploadRoot.resolve(cleanName).normalize();
            if (!path.startsWith(uploadRoot) || !Files.exists(path)) {
                return ResponseEntity.status(HttpStatus.NOT_FOUND).body(null);
            }
            byte[] fileContent = Files.readAllBytes(path);
            MediaType mediaType = cleanName.toLowerCase().endsWith(".docx")
                    ? MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.wordprocessingml.document")
                    : MediaType.APPLICATION_PDF;

            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + cleanName + "\"")
                    .contentType(mediaType)
                    .body(fileContent);

        } catch (IOException e) {
            return ResponseEntity.status(HttpStatus.NOT_FOUND).body(null);
        }
    }
}