package com.superapp.invites;

import org.springframework.http.HttpStatus;

class InviteException extends RuntimeException {

	private final HttpStatus status;

	InviteException(HttpStatus status, String message) {
		super(message);
		this.status = status;
	}

	HttpStatus status() {
		return status;
	}

}
