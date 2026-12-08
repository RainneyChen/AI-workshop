package com.workshop.dutyswap;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class DutySwapApplication {

	public static void main(String[] args) throws IOException {
		// SQLite 不會自動建立上層目錄；預設 app.db-path 為 data/dutyswap.db
		Files.createDirectories(Path.of("data"));
		SpringApplication.run(DutySwapApplication.class, args);
	}

}
