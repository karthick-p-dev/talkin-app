package com.talkin;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class TalkinApplication {
    public static void main(String[] args) {
        SpringApplication.run(TalkinApplication.class, args);
    }
}
