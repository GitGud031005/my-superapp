package com.superapp.identity;

import java.io.IOException;
import java.util.List;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * A session that began from a link in an invitation mail may only answer that invitation. Everything else is refused
 * until the person signs in again the normal way. It never creates a session.
 */
class RestrictedSessionFilter extends OncePerRequestFilter {

	static final String ATTRIBUTE = "identity.restricted";

	private static final List<String> ALLOWED = List.of("/api/me", "/api/logout", "/api/invites/rsvp");

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		HttpSession session = request.getSession(false);
		if (session != null && Boolean.TRUE.equals(session.getAttribute(ATTRIBUTE)) && !allowed(request.getRequestURI())) {
			response.setStatus(HttpStatus.FORBIDDEN.value());
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.getWriter().write("{\"error\":\"restricted\"}");
			return;
		}
		chain.doFilter(request, response);
	}

	private static boolean allowed(String path) {
		return ALLOWED.stream().anyMatch((prefix) -> path.equals(prefix) || path.startsWith(prefix + "/"));
	}

}
