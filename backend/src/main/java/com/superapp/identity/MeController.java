package com.superapp.identity;

import java.util.UUID;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
class MeController {

	private final AppUserRepository users;

	MeController(AppUserRepository users) {
		this.users = users;
	}

	@GetMapping("/api/me")
	MeResponse me(@AuthenticationPrincipal OAuth2User principal, HttpServletRequest request) {
		AppUser user = users.findByGoogleSubject(principal.getName())
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
		HttpSession session = request.getSession(false);
		boolean restricted = session != null && Boolean.TRUE.equals(session.getAttribute(RestrictedSessionFilter.ATTRIBUTE));
		return new MeResponse(user.id(), user.email(), user.displayName(), user.pictureUrl(), restricted);
	}

	record MeResponse(UUID id, String email, String name, String pictureUrl, boolean restricted) {

	}

}
