package com.superapp.ledger;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;

/** What other modules may know about members: who they are and how to reach them, never their debts. */
@Component
public class MemberDirectory {

	public record Contact(UUID id, String name, String email) {

	}

	private final LedgerRepository repository;

	MemberDirectory(LedgerRepository repository) {
		this.repository = repository;
	}

	public List<Contact> contacts() {
		return repository.contacts();
	}

}
