package com.sprout.backend;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class SproutBackendApplication {

    public static void main(String[] args) {
        SpringApplication.run(SproutBackendApplication.class, args);
    }
}
