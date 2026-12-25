package com.superapp.identity;

import java.io.IOException;
import java.util.Arrays;

import jakarta.servlet.ServletException;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.core.user.OAuth2User;
import org.springframework.security.web.authentication.SimpleUrlAuthenticationSuccessHandler;
import org.springframework.stereotype.Component;

@Component
class LoginSuccessHandler extends SimpleUrlAuthenticationSuccessHandler {

	/**
	 * Set by the browser just before it leaves for Google from an invitation link. It can only restrict a session, never
	 * widen one, so it needs no signature.
	 */
	static final String MAIL_LOGIN_COOKIE = "rsvp_login";

	private static final String MAIL_TARGET = "/ledger/rsvp";

	private final AppUserRepository users;

	LoginSuccessHandler(AppUserRepository users) {
		super("/ledger");
		setAlwaysUseDefaultTargetUrl(true);
		this.users = users;
	}

	@Override
	public void onAuthenticationSuccess(HttpServletRequest request, HttpServletResponse response,
			Authentication authentication) throws IOException, ServletException {
		OAuth2User principal = (OAuth2User) authentication.getPrincipal();
		String email = principal.getAttribute("email");
		String name = principal.getAttribute("name");
		users.upsert(principal.getName(), email, name != null ? name : email, principal.getAttribute("picture"));

		boolean fromMail = request.getCookies() != null
				&& Arrays.stream(request.getCookies()).anyMatch((cookie) -> MAIL_LOGIN_COOKIE.equals(cookie.getName()));
		if (fromMail) {
			request.getSession().setAttribute(RestrictedSessionFilter.ATTRIBUTE, true);
			Cookie expired = new Cookie(MAIL_LOGIN_COOKIE, "");
			expired.setMaxAge(0);
			expired.setPath("/");
			response.addCookie(expired);
			getRedirectStrategy().sendRedirect(request, response, MAIL_TARGET);
			return;
		}
		request.getSession().removeAttribute(RestrictedSessionFilter.ATTRIBUTE);
		super.onAuthenticationSuccess(request, response, authentication);
	}

}
