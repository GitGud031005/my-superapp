package com.superapp.ledger;

import java.time.LocalDate;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Let the invitation module suppress a review without exposing anyone's balance. */
@Component
public class BadmintonCharges {

	private final JdbcClient jdbc;

	BadmintonCharges(JdbcClient jdbc) {
		this.jdbc = jdbc;
	}

	public boolean recorded(LocalDate date) {
		return jdbc.sql("SELECT EXISTS (SELECT FROM ledger.expense WHERE badminton_date = :date)")
			.param("date", date).query(Boolean.class).single();
	}

}
