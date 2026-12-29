package com.superapp.invites;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.nullValue;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oauth2Login;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.regex.MatchResult;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import jakarta.servlet.http.Cookie;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import com.jayway.jsonpath.JsonPath;
import com.superapp.TestcontainersConfiguration;

@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = { "ledger.admin-emails=boss@example.com", "invites.secret=" + InviteApiTests.KEY,
		"invites.public-url=https://app.example.com/" })
@AutoConfigureMockMvc
class InviteApiTests {

	static final String KEY = "test-secret-0123456789-0123456789";

	private static final String ADMIN = "/api/ledger/admin/badminton";

	private static final String AN = "an@example.com";

	private static final String WEDNESDAY = "2026-12-02";

	private static final String THURSDAY = "2026-12-03";

	private static final String FRIDAY = "2026-12-04";

	private static final String SATURDAY = "2026-12-05";

	private static final String SUNDAY = "2026-12-06";

	@Autowired
	MockMvc mvc;

	@Autowired
	JdbcClient jdbc;

	@MockitoBean
	Clock clock;

	@BeforeEach
	void clean() {
		jdbc.sql("DELETE FROM invites.schedule").update();
		jdbc.sql("DELETE FROM ledger.payment").update();
		jdbc.sql("DELETE FROM ledger.expense").update();
		jdbc.sql("DELETE FROM ledger.member").update();
		jdbc.sql("DELETE FROM identity.spring_session").update();
		today(THURSDAY);
	}

	private void today(String date) {
		at(date, 8);
	}

	private void at(String date, int hour) {
		ZoneId zone = ZoneId.of("Asia/Ho_Chi_Minh");
		when(clock.getZone()).thenReturn(zone);
		when(clock.instant()).thenReturn(LocalDate.parse(date).atTime(hour, 0).atZone(zone).toInstant());
	}

	private static RequestPostProcessor user(String email) {
		return oauth2Login().attributes((attributes) -> {
			attributes.put("sub", "sub-" + email);
			attributes.put("email", email);
			attributes.put("email_verified", true);
		});
	}

	private ResultActions adminPut(String url, String json) throws Exception {
		String csrf = mvc.perform(get("/api/ledger/me").with(user("boss@example.com")))
			.andReturn()
			.getResponse()
			.getCookie("XSRF-TOKEN")
			.getValue();
		return mvc.perform(put(url).with(user("boss@example.com"))
			.cookie(new Cookie("XSRF-TOKEN", csrf))
			.header("X-XSRF-TOKEN", csrf)
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions adminGet() throws Exception {
		return mvc.perform(get(ADMIN).with(user("boss@example.com")));
	}

	private static String schedule(boolean enabled, String venue, String start, String end, String mapUrl) {
		return """
				{"enabled":%s,"playDay":6,"startTime":"%s","endTime":"%s","venue":"%s","mapUrl":"%s","sendDay":4}
				""".formatted(enabled, start, end, venue, mapUrl);
	}

	private void enable() throws Exception {
		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "19:00", "21:00", "")).andExpect(status().isOk());
	}

	private String member(String name, String email) {
		return jdbc.sql("INSERT INTO ledger.member (name, email) VALUES (:name, :email) RETURNING id")
			.param("name", name)
			.param("email", email)
			.query(UUID.class)
			.single()
			.toString();
	}

	private String recipient(String name, String email) throws Exception {
		String id = member(name, email);
		receives(id, true).andExpect(status().isOk());
		return id;
	}

	private ResultActions receives(String id, boolean receives) throws Exception {
		return adminPut(ADMIN + "/members/" + id, "{\"receives\":" + receives + "}");
	}

	private String outbox() throws Exception {
		return mvc.perform(get("/api/invites/outbox").header("X-Invite-Key", KEY))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	private String mailFor(String memberId) throws Exception {
		return mvc.perform(get("/api/invites/outbox/{id}", memberId).header("X-Invite-Key", KEY))
			.andExpect(status().isOk())
			.andReturn()
			.getResponse()
			.getContentAsString();
	}

	private List<String> pendingIds() throws Exception {
		return JsonPath.read(outbox(), "$.memberIds");
	}

	private List<String> addressees() throws Exception {
		List<String> addresses = new ArrayList<>();
		for (String id : pendingIds()) {
			addresses.add(JsonPath.read(mailFor(id), "$.mails[0].to"));
		}
		return addresses;
	}

	private ResultActions anonymousPost(String url, String json) throws Exception {
		return mvc.perform(post(url).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	private ResultActions scriptPost(String url, String json) throws Exception {
		return mvc.perform(post(url).header("X-Invite-Key", KEY).contentType(MediaType.APPLICATION_JSON).content(json));
	}

	private void markSent(String id) throws Exception {
		scriptPost("/api/invites/outbox/sent", "{\"memberId\":\"%s\",\"playDate\":\"%s\"}".formatted(id, SATURDAY))
			.andExpect(status().isNoContent());
	}

	private static String tokenIn(String mailText) {
		Matcher matcher = Pattern.compile("#t=([A-Za-z0-9_.-]+)&a=yes").matcher(mailText);
		assertThat(matcher.find()).isTrue();
		return matcher.group(1);
	}

	private String tokenForFirstMail() throws Exception {
		return tokenIn(JsonPath.read(mailFor(pendingIds().getFirst()), "$.mails[0].text"));
	}

	private ResultActions signedPost(String url, String json, RequestPostProcessor signedIn) throws Exception {
		return mvc.perform(post(url).with(signedIn)
			.cookie(new Cookie("XSRF-TOKEN", "t"))
			.header("X-XSRF-TOKEN", "t")
			.contentType(MediaType.APPLICATION_JSON)
			.content(json));
	}

	private ResultActions answer(String token, boolean going) throws Exception {
		return answer(token, going, user(AN));
	}

	private ResultActions answer(String token, boolean going, RequestPostProcessor signedIn) throws Exception {
		return signedPost("/api/invites/rsvp", "{\"token\":\"%s\",\"going\":%s}".formatted(token, going), signedIn);
	}

	private ResultActions lookup(String token, RequestPostProcessor signedIn) throws Exception {
		return signedPost("/api/invites/rsvp/lookup", "{\"token\":\"" + token + "\"}", signedIn);
	}

	@Test
	void splitIsPrivateUsesTheRightDateAndOnlyChargesOnceAfterReview() throws Exception {
		enable();
		String an = recipient("An", AN);
		String ben = recipient("Ben", "ben@example.com");
		String boss = recipient("Boss", "boss@example.com");
		recipient("Chi", "chi@example.com");
		answer(tokenIn(JsonPath.read(mailFor(an), "$.mails[0].text")), true).andExpect(status().isOk());
		answer(tokenIn(JsonPath.read(mailFor(ben), "$.mails[0].text")), false, user("ben@example.com")).andExpect(status().isOk());
		answer(tokenIn(JsonPath.read(mailFor(boss), "$.mails[0].text")), true, user("boss@example.com")).andExpect(status().isOk());
		assertThat(JsonPath.<Object>read(outbox(), "$.splitReminder")).isNull();
		today(SATURDAY);
		long expected = LocalDate.parse(SATURDAY).atTime(22, 0).atZone(clock.getZone()).toInstant().toEpochMilli();
		assertThat(JsonPath.<Long>read(outbox(), "$.splitReminder.sendAt")).isEqualTo(expected);
		String split = ADMIN + "/split?date=" + SATURDAY;
		mvc.perform(get(split).with(user(AN))).andExpect(status().isForbidden());
		mvc.perform(get(split).with(user("boss@example.com"))).andExpect(status().isConflict());
		at(SATURDAY, 21);
		mvc.perform(get(split).with(user("boss@example.com"))).andExpect(status().isOk())
			.andExpect(jsonPath("$.memberIds.length()").value(1)).andExpect(jsonPath("$.memberIds[0]").value(an.toString())).andExpect(jsonPath("$.recorded").value(false));
		today(SUNDAY);
		mvc.perform(get(split).with(user("boss@example.com"))).andExpect(status().isOk())
			.andExpect(jsonPath("$.memberIds.length()").value(1)).andExpect(jsonPath("$.memberIds[0]").value(an.toString()));
		assertThat(jdbc.sql("SELECT count(*) FROM ledger.expense").query(Integer.class).single()).isZero();
		String edited = """
				{"type":"GROUP","date":"%s","badmintonDate":"%s","note":"Badminton","total":390000,"ownerShares":1,
				 "participants":[{"memberId":"%s","shares":1},{"memberId":"%s","shares":1}]}
				""".formatted(SATURDAY, SATURDAY, an, ben);
		String expenses = "/api/ledger/admin/expenses";
		signedPost(expenses, edited, user(AN)).andExpect(status().isForbidden());
		signedPost(expenses, edited, user("boss@example.com")).andExpect(status().isCreated())
			.andExpect(jsonPath("$.shareAmount").value(130000)).andExpect(jsonPath("$.totalShares").value(3));
		signedPost(expenses, edited, user("boss@example.com")).andExpect(status().isConflict());
		assertThat(jdbc.sql("SELECT count(*) FROM ledger.expense_share").query(Integer.class).single()).isEqualTo(2);
		mvc.perform(get(split).with(user("boss@example.com"))).andExpect(jsonPath("$.recorded").value(true));
		at(SATURDAY, 22);
		assertThat(JsonPath.<Object>read(outbox(), "$.splitReminder")).isNull();
	}

	@Test
	void splitReminderHandlesMidnightAndDisabledSchedules() throws Exception {
		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "21:00", "23:30", "")).andExpect(status().isOk());
		at(SUNDAY, 0);
		assertThat(JsonPath.<String>read(outbox(), "$.splitReminder.playDate")).isEqualTo(SATURDAY);
		adminPut(ADMIN + "/schedule", schedule(false, "Court A", "21:00", "23:30", "")).andExpect(status().isOk());
		assertThat(JsonPath.<Object>read(outbox(), "$.splitReminder")).isNull();
	}

	@Test
	void theScriptNeedsTheKey() throws Exception {
		mvc.perform(get("/api/invites/outbox")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/invites/outbox").header("X-Invite-Key", "wrong")).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/invites/outbox/{id}", UUID.randomUUID())).andExpect(status().isUnauthorized());
		mvc.perform(get("/api/invites/outbox/{id}", UUID.randomUUID()).header("X-Invite-Key", "wrong"))
			.andExpect(status().isUnauthorized());
		anonymousPost("/api/invites/outbox/sent", "{\"memberId\":\"%s\",\"playDate\":\"%s\"}".formatted(UUID.randomUUID(), SATURDAY))
			.andExpect(status().isUnauthorized());
		anonymousPost("/api/invites/preview", "{\"email\":\"an@example.com\"}").andExpect(status().isUnauthorized());
	}

	@Test
	void theAnswerEndpointsRefuseAnonymousRequests() throws Exception {
		anonymousPost("/api/invites/rsvp", "{\"token\":\"x\",\"going\":true}").andExpect(status().is4xxClientError());
		anonymousPost("/api/invites/rsvp/lookup", "{\"token\":\"x\"}").andExpect(status().is4xxClientError());
		assertThat(jdbc.sql("SELECT count(*) FROM identity.spring_session").query(Long.class).single()).isZero();
	}

	@Test
	void onlyTheAdminSeesAndChangesTheSchedule() throws Exception {
		mvc.perform(get(ADMIN)).andExpect(status().isUnauthorized());
		mvc.perform(get(ADMIN).with(user("friend@example.com"))).andExpect(status().isForbidden());
	}

	@Test
	void startsSwitchedOffAndSendsNothing() throws Exception {
		recipient("An", "an@example.com");

		adminGet().andExpect(jsonPath("$.configured").value(true))
			.andExpect(jsonPath("$.schedule.enabled").value(false))
			.andExpect(jsonPath("$.schedule.startTime").value("19:00"))
			.andExpect(jsonPath("$.playDate").value(SATURDAY));
		assertThat(addressees()).isEmpty();
	}

	@Test
	void rejectsAScheduleThatWouldMakeABrokenMail() throws Exception {
		adminPut(ADMIN + "/schedule", schedule(true, " ", "19:00", "21:00", "")).andExpect(status().isBadRequest());
		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "21:00", "19:00", "")).andExpect(status().isBadRequest());
		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "19:00", "21:00", "javascript:alert(1)"))
			.andExpect(status().isBadRequest());
		adminPut(ADMIN + "/schedule", schedule(false, "Court A\\nCourt B", "19:00", "21:00", ""))
			.andExpect(status().isBadRequest());
		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "19:00", "21:00", "https:///missing-host"))
			.andExpect(status().isBadRequest());
		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "19:00", "21:00", "https://example.com/%"))
			.andExpect(status().isBadRequest());
	}

	@Test
	void onlyMembersWithAnEmailCanReceive() throws Exception {
		String id = member("An", null);

		receives(id, true).andExpect(status().isBadRequest());
		receives(UUID.randomUUID().toString(), true).andExpect(status().isNotFound());
		adminGet().andExpect(jsonPath("$.members[0].email").value(nullValue()))
			.andExpect(jsonPath("$.members[0].receives").value(false));
	}

	@Test
	void sendsOnceADayFromTheSendDayToThePlayDay() throws Exception {
		enable();
		String id = recipient("An", "an@example.com");
		member("Binh", "binh@example.com");

		today(WEDNESDAY);
		assertThat(addressees()).isEmpty();

		today(THURSDAY);
		assertThat(addressees()).containsExactly("an@example.com");
		markSent(id);
		assertThat(addressees()).isEmpty();

		today(FRIDAY);
		assertThat(addressees()).containsExactly("an@example.com");

		today(SATURDAY);
		assertThat(addressees()).containsExactly("an@example.com");

		today(SUNDAY);
		assertThat(addressees()).isEmpty();
	}

	@Test
	void onlyAcceptedGuestsGetTheNoticeOnceTheDayBefore() throws Exception {
		enable();
		String an = recipient("An", AN);
		String token = tokenForFirstMail();
		markSent(an);
		answer(token, true).andExpect(status().isOk());
		assertThat(pendingIds()).isEmpty();
		String binh = recipient("Binh", "binh@example.com");
		String chi = recipient("Chi", "chi@example.com");
		answer(tokenIn(JsonPath.read(mailFor(chi), "$.mails[0].text")), false, user("chi@example.com"))
			.andExpect(status().isOk());

		today(FRIDAY);
		assertThat(pendingIds()).containsExactlyInAnyOrder(an, binh);
		assertThat(JsonPath.<String>read(mailFor(binh), "$.mails[0].subject")).isEqualTo("Thư thách đấu");
		String notice = mailFor(an);
		assertThat(JsonPath.<String>read(notice, "$.mails[0].subject")).isEqualTo("Thư xác nhận");
		assertThat(JsonPath.<String>read(notice, "$.mails[0].text")).contains("Thứ Bảy · 05/12", "19:00–21:00", "Court A")
			.doesNotContain("http", "Tiếp chiêu", "Cáo lui");
		assertThat(JsonPath.<String>read(notice, "$.mails[0].html")).doesNotContain("href=", "/ledger/rsvp", "<button");
		markSent(an);
		assertThat(pendingIds()).containsExactly(binh);
		assertThat(JsonPath.<List<?>>read(mailFor(an), "$.mails")).isEmpty();
		lookup(token, user(AN)).andExpect(status().isOk()).andExpect(jsonPath("$.going").value(true));
		today(SATURDAY);
		assertThat(pendingIds()).containsExactly(binh);
	}

	@Test
	void reminderRechecksWithdrawalsAndMailSwitchesWhenFetched() throws Exception {
		enable();
		String id = recipient("An", AN);
		String token = tokenForFirstMail();
		answer(token, true).andExpect(status().isOk());
		assertThat(pendingIds()).isEmpty();
		today(FRIDAY);
		assertThat(pendingIds()).containsExactly(id);
		answer(token, false).andExpect(status().isOk());
		assertThat(JsonPath.<List<?>>read(mailFor(id), "$.mails")).isEmpty();
		answer(token, true).andExpect(status().isOk());
		receives(id, false).andExpect(status().isOk());
		assertThat(pendingIds()).isEmpty();
		receives(id, true).andExpect(status().isOk());
		adminPut(ADMIN + "/schedule", schedule(false, "Court A", "19:00", "21:00", "")).andExpect(status().isOk());
		assertThat(pendingIds()).isEmpty();
	}

	@Test
	void reminderUsesTheSavedCourtNumberAndHidesItWhenCleared() throws Exception {
		String schedule = schedule(true, "Court A", "19:00", "21:00", "");
		String numbered = schedule.replace("\"playDay\":6", "\"playDay\":6,\"courtNumber\":\" 5 \"");
		adminPut(ADMIN + "/schedule", numbered).andExpect(status().isOk())
			.andExpect(jsonPath("$.schedule.courtNumber").value("5"));
		adminPut(ADMIN + "/schedule", schedule).andExpect(status().isOk());
		String preview = "{\"email\":\"an@example.com\",\"reminder\":true}";
		scriptPost("/api/invites/preview", preview)
			.andExpect(jsonPath("$.mails[0].text").value(containsString("Court A · Sân 5")));
		adminPut(ADMIN + "/schedule", numbered.replace(" 5 ", "")).andExpect(status().isOk());
		scriptPost("/api/invites/preview", preview)
			.andExpect(jsonPath("$.mails[0].text").value(not(containsString(" · Sân"))))
			.andExpect(jsonPath("$.mails[0].html").value(not(containsString(">Sân</div>"))));
	}

	@Test
	void previewingTheNoticeDoesNotSendOrChangeAttendance() throws Exception {
		enable();
		String id = recipient("An", AN);
		scriptPost("/api/invites/preview", "{\"email\":\"an@example.com\",\"reminder\":true}")
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.mails[0].subject").value("Thư xác nhận"))
			.andExpect(jsonPath("$.mails[0].inline['loi-hen']").value("loi-hen"))
			.andExpect(jsonPath("$.mails[0].inline['mat-na']").doesNotExist());
		assertThat(pendingIds()).containsExactly(id);
		adminGet().andExpect(jsonPath("$.members[0].going").value(nullValue()))
			.andExpect(jsonPath("$.members[0].lastSentOn").value(nullValue()));
	}

	@Test
	void stopsOnceAnsweredOrSwitchedOff() throws Exception {
		enable();
		String an = recipient("An", "an@example.com");
		String binh = recipient("Binh", "binh@example.com");

		answer(tokenIn(JsonPath.read(mailFor(an), "$.mails[0].text")), false).andExpect(status().isOk());
		assertThat(addressees()).containsExactly("binh@example.com");
		assertThat(JsonPath.<List<?>>read(mailFor(an), "$.mails")).isEmpty();
		assertThat(JsonPath.<Map<?, ?>>read(mailFor(an), "$.images")).isEmpty();

		receives(binh, false).andExpect(status().isOk());
		assertThat(addressees()).isEmpty();
		adminGet().andExpect(jsonPath("$.members[0].id").value(an)).andExpect(jsonPath("$.members[0].going").value(false));
	}

	@Test
	void omitsTheRecipientNameAndEscapesTheVenue() throws Exception {
		adminPut(ADMIN + "/schedule", schedule(true, "Court <b>A</b> & B", "19:00", "21:00", ""))
			.andExpect(status().isOk());
		String id = recipient("<b>An</b>", "an@example.com");
		String outbox = mailFor(id);
		String html = JsonPath.read(outbox, "$.mails[0].html");
		String text = JsonPath.read(outbox, "$.mails[0].text");

		assertThat(JsonPath.<String>read(outbox, "$.mails[0].subject")).isEqualTo("Thư thách đấu");
		assertThat(html).contains("Court &lt;b&gt;A&lt;/b&gt; &amp; B", "Thứ Bảy · 05/12", "19:00–21:00",
				"https://app.example.com/ledger/rsvp#t=",
				"https://www.google.com/maps/search/?api=1&amp;query=Court+%3Cb%3EA%3C%2Fb%3E+%26+B")
			.doesNotContain("<b>An</b>", "&lt;b&gt;An&lt;/b&gt;", "{{");
		assertThat(text).contains("Court <b>A</b> & B").doesNotContain("<b>An</b>", "&lt;b&gt;An&lt;/b&gt;", "{{");

		Map<String, String> inline = JsonPath.read(outbox, "$.mails[0].inline");
		Map<String, String> images = JsonPath.read(outbox, "$.images");
		var contentIds = Pattern.compile("cid:([a-z-]+)").matcher(html).results()
			.map(MatchResult::group).map((cid) -> cid.substring(4)).toList();
		assertThat(contentIds).hasSize(4).containsExactlyInAnyOrderElementsOf(inline.keySet());
		assertThat(images.keySet()).containsExactlyInAnyOrderElementsOf(inline.values());
		assertThat(images.values()).allSatisfy((data) -> assertThat(data).startsWith("iVBORw0KGgo"));
	}

	@Test
	void thePendingListContainsIdsAndNoMailContent() throws Exception {
		enable();
		String id = recipient("An", "an@example.com");

		mvc.perform(get("/api/invites/outbox").header("X-Invite-Key", KEY))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.playDate").value(SATURDAY))
			.andExpect(jsonPath("$.memberIds[0]").value(id))
			.andExpect(jsonPath("$.mails").doesNotExist())
			.andExpect(jsonPath("$.images").doesNotExist());
	}

	@Test
	void theSameLetterIsUsedForTheNextDaysReminder() throws Exception {
		enable();
		String id = recipient("An", "an@example.com");
		var first = JsonPath.<String>read(mailFor(id), "$.images['mat-thu']");
		markSent(id);
		assertThat(JsonPath.<List<?>>read(mailFor(id), "$.mails")).isEmpty();

		today(FRIDAY);
		assertThat(JsonPath.<String>read(mailFor(id), "$.images['mat-thu']")).isEqualTo(first);
	}

	@Test
	void aPreviewNeedsAVenue() throws Exception {
		scriptPost("/api/invites/preview", "{\"email\":\"an@example.com\"}").andExpect(status().isBadRequest())
			.andExpect(jsonPath("$.error").value("Write where you play first."));
	}

	@Test
	void theLinkWorksForTheGoogleAccountThatReceivedItAndCanBeChanged() throws Exception {
		enable();
		recipient("An", AN);
		String token = tokenForFirstMail();

		lookup(token, user(AN)).andExpect(status().isOk())
			.andExpect(jsonPath("$.name").value("An"))
			.andExpect(jsonPath("$.playDate").value(SATURDAY))
			.andExpect(jsonPath("$.venue").value("Court A"))
			.andExpect(jsonPath("$.going").doesNotExist());
		answer(token, true, user("An@Example.com")).andExpect(status().isOk()).andExpect(jsonPath("$.going").value(true));
		answer(token, false).andExpect(status().isOk()).andExpect(jsonPath("$.going").value(false));
	}

	@Test
	void staleMailChoicesCannotOverwriteTheFirstAnswerOrAnExplicitChange() throws Exception {
		enable();
		String id = recipient("An", AN);
		String token = tokenForFirstMail();
		markSent(id);
		String first = "{\"token\":\"%s\",\"going\":%s,\"onlyIfUnanswered\":true}";

		signedPost("/api/invites/rsvp", first.formatted(token, false), user(AN))
			.andExpect(status().isOk()).andExpect(jsonPath("$.going").value(false));
		signedPost("/api/invites/rsvp", first.formatted(token, true), user(AN))
			.andExpect(status().isOk()).andExpect(jsonPath("$.going").value(false));
		answer(token, true).andExpect(status().isOk()).andExpect(jsonPath("$.going").value(true));
		signedPost("/api/invites/rsvp", first.formatted(token, false), user(AN))
			.andExpect(status().isOk()).andExpect(jsonPath("$.going").value(true));
	}

	@Test
	void anotherGoogleAccountCannotReadOrAnswerTheLink() throws Exception {
		enable();
		String an = recipient("An", AN);
		String token = tokenForFirstMail();
		RequestPostProcessor unverified = oauth2Login().attributes((attributes) -> {
			attributes.put("sub", "sub-unverified");
			attributes.put("email", AN);
			attributes.put("email_verified", false);
		});

		lookup(token, user("binh@example.com")).andExpect(status().isForbidden())
			.andExpect(jsonPath("$.error").value("This invitation belongs to another Google account."));
		answer(token, true, user("binh@example.com")).andExpect(status().isForbidden());
		lookup(token, unverified).andExpect(status().isForbidden());
		answer(token, true, unverified).andExpect(status().isForbidden());

		adminGet().andExpect(jsonPath("$.members[0].id").value(an)).andExpect(jsonPath("$.members[0].going").value(nullValue()));
	}

	@Test
	void refusesBadAndExpiredLinks() throws Exception {
		enable();
		String id = recipient("An", "an@example.com");
		String token = tokenForFirstMail();

		answer(token + "x", true).andExpect(status().isNotFound());
		today(SUNDAY);
		answer(token, true).andExpect(status().isGone());

		today(THURSDAY);
		jdbc.sql("DELETE FROM ledger.member WHERE id = :id").param("id", UUID.fromString(id)).update();
		answer(token, true).andExpect(status().isNotFound());
	}

	@Test
	void aLinkStopsWorkingWhenThePlayDayMoves() throws Exception {
		enable();
		recipient("An", "an@example.com");
		String token = tokenForFirstMail();

		adminPut(ADMIN + "/schedule", schedule(true, "Court A", "19:00", "21:00", "").replace("\"playDay\":6", "\"playDay\":7"))
			.andExpect(status().isOk());

		answer(token, true).andExpect(status().isGone());
		lookup(token, user(AN)).andExpect(status().isGone());
	}

	@Test
	void refusesAnOversizedToken() throws Exception {
		answer(".".repeat(201), true).andExpect(status().isBadRequest());
	}

	@Test
	void aPreviewIsNeverRecordedAsSent() throws Exception {
		enable();
		recipient("An", "an@example.com");

		scriptPost("/api/invites/preview", "{\"email\":\"AN@example.com\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.mails[0].inline['an-tich']").value("an-tich"))
			.andExpect(jsonPath("$.mails[0].inline['mat-thu']").value("mat-thu"))
			.andExpect(jsonPath("$.mails[0].subject").value("Thư thách đấu"));
		scriptPost("/api/invites/preview", "{\"email\":\"nobody@example.com\"}").andExpect(status().isOk())
			.andExpect(jsonPath("$.mails[0].to").value("nobody@example.com"));

		assertThat(addressees()).containsExactly("an@example.com");
	}

}
