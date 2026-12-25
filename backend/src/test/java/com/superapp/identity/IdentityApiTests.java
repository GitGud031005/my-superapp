package com.superapp.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.stereotype.Controller;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.web.bind.annotation.GetMapping;

import org.springframework.web.bind.annotation.ResponseBody;

import com.superapp.TestcontainersConfiguration;

@Import(TestcontainersConfiguration.class)
@SpringBootTest
@AutoConfigureMockMvc
class IdentityApiTests {

	private static final String SUBJECT = "google-subject-1";

	@Autowired
	MockMvc mvc;

	@Autowired
	AppUserRepository users;

	@Autowired
	JdbcClient jdbc;

	@BeforeEach
	void cleanDatabase() {
		jdbc.sql("DELETE FROM identity.spring_session").update();
		jdbc.sql("DELETE FROM identity.app_user").update();
	}

	private RequestPostProcessor signedIn() {
		return oauth2Login().attributes((attributes) -> attributes.put("sub", SUBJECT));
	}

	@Test
	void meRejectsAnonymousRequestsWithJsonInsteadOfRedirecting() throws Exception {
		mvc.perform(get("/api/me"))
			.andExpect(status().isUnauthorized())
			.andExpect(header().doesNotExist("Location"))
			.andExpect(jsonPath("$.error").value("unauthenticated"));
	}

	@Test
	void otherApiPathsRequireAuthentication() throws Exception {
		mvc.perform(get("/api/anything")).andExpect(status().isUnauthorized());
	}

	@Test
	void meReturnsTheStoredUser() throws Exception {
		AppUser user = users.upsert(SUBJECT, "ada@example.com", "Ada Lovelace", "https://example.com/ada.png");

		mvc.perform(get("/api/me").with(signedIn()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.id").value(user.id().toString()))
			.andExpect(jsonPath("$.email").value("ada@example.com"))
			.andExpect(jsonPath("$.name").value("Ada Lovelace"))
			.andExpect(jsonPath("$.pictureUrl").value("https://example.com/ada.png"))
			.andExpect(jsonPath("$.restricted").value(false));
	}

	@Test
	void aSessionFromAMailLinkOnlyReachesMeLogoutAndTheAnswerEndpoints() throws Exception {
		users.upsert(SUBJECT, "ada@example.com", "Ada Lovelace", null);
		var started = mvc.perform(get("/api/test/restrict").with(signedIn())).andExpect(status().isOk()).andReturn().getResponse();
		Cookie session = started.getCookie("SESSION");
		assertThat(session).as("cookies: %s", (Object) started.getCookies()).isNotNull();

		mvc.perform(get("/api/me").with(signedIn()).cookie(session))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.restricted").value(true));
		mvc.perform(get("/api/anything").with(signedIn()).cookie(session))
			.andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("restricted"));
		mvc.perform(get("/api/ledger/me").with(signedIn()).cookie(session)).andExpect(status().isForbidden());
		mvc.perform(post("/api/invites/rsvp/lookup").with(signedIn()).cookie(session, new Cookie("XSRF-TOKEN", "t"))
				.header("X-XSRF-TOKEN", "t")
				.contentType(MediaType.APPLICATION_JSON)
				.content("{\"token\":\"x\"}"))
			.andExpect(status().isNotFound());
		mvc.perform(get("/api/oauth2/authorization/google").cookie(session)).andExpect(status().is3xxRedirection());
		mvc.perform(post("/api/logout").with(signedIn()).cookie(session, new Cookie("XSRF-TOKEN", "t")).header("X-XSRF-TOKEN", "t"))
			.andExpect(status().isNoContent());
	}

	@Controller
	static class RestrictEndpoint {

		@GetMapping("/api/test/restrict")
		@ResponseBody
		String restrict(HttpServletRequest request) {
			request.getSession().setAttribute(RestrictedSessionFilter.ATTRIBUTE, true);
			return "ok";
		}

	}

	@TestConfiguration
	static class RestrictConfig {

		@Bean
		RestrictEndpoint restrictEndpoint() {
			return new RestrictEndpoint();
		}

	}

	@Test
	void meRejectsASessionWhoseUserIsGone() throws Exception {
		mvc.perform(get("/api/me").with(signedIn())).andExpect(status().isUnauthorized());
	}

	@Test
	void logoutWithoutCsrfTokenIsRejected() throws Exception {
		mvc.perform(post("/api/logout").with(signedIn())).andExpect(status().isForbidden());
	}

	@Test
	void logoutWithCsrfCookieAndHeaderReturnsNoContent() throws Exception {
		users.upsert(SUBJECT, "ada@example.com", "Ada Lovelace", null);

		String token = mvc.perform(get("/api/me").with(signedIn()))
			.andExpect(cookie().exists("XSRF-TOKEN"))
			.andReturn()
			.getResponse()
			.getCookie("XSRF-TOKEN")
			.getValue();

		mvc.perform(post("/api/logout")
				.with(signedIn())
				.cookie(new Cookie("XSRF-TOKEN", token))
				.header("X-XSRF-TOKEN", token))
			.andExpect(status().isNoContent());
	}

	@Test
	void healthEndpointsArePublic() throws Exception {
		mvc.perform(get("/actuator/health")).andExpect(status().isOk());
		mvc.perform(get("/actuator/health/liveness")).andExpect(status().isOk());
		mvc.perform(get("/actuator/health/readiness")).andExpect(status().isOk());
	}

	@Test
	void anonymousRequestsDoNotCreateSessionRows() throws Exception {
		mvc.perform(get("/api/me")).andExpect(status().isUnauthorized());
		mvc.perform(get("/actuator/health/liveness")).andExpect(status().isOk());

		assertThat(jdbc.sql("SELECT count(*) FROM identity.spring_session").query(Long.class).single()).isZero();
	}

	@Test
	void sessionCleanupIsNotScheduled() {
		assertThat(Thread.getAllStackTraces().keySet()).noneMatch((thread) -> thread.getName().startsWith("spring-session-"));
	}

	@Test
	void oauthEndpointsLiveUnderApi() throws Exception {
		mvc.perform(get("/api/oauth2/authorization/google"))
			.andExpect(status().is3xxRedirection())
			.andExpect(header().string("Location", org.hamcrest.Matchers.containsString("accounts.google.com")))
			.andExpect(header().string("Location", org.hamcrest.Matchers.containsString("redirect_uri=http://localhost/api/login/oauth2/code/google")));
	}

}
