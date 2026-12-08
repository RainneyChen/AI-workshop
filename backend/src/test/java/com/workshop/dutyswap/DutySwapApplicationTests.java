package com.workshop.dutyswap;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

@SpringBootTest
class DutySwapApplicationTests {

	// 不用 @TempDir：Spring 快取的 context 在 JUnit 清理時仍持有 SQLite 檔，Windows 上會刪除失敗
	@DynamicPropertySource
	static void dbPath(DynamicPropertyRegistry registry) throws IOException {
		Path db = Files.createDirectories(Path.of("target", "test-db")).resolve("context-" + UUID.randomUUID() + ".db");
		registry.add("app.db-path", db::toString);
	}

	@Autowired
	JdbcClient jdbcClient;

	@Test
	void contextLoads() {
		Integer foreignKeys = jdbcClient.sql("PRAGMA foreign_keys").query(Integer.class).single();
		assertThat(foreignKeys).isEqualTo(1);
	}

}
