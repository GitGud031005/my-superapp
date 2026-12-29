package com.superapp.invites;

import java.time.LocalDate;
import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.superapp.identity.CurrentUser;
import com.superapp.invites.InvitesApi.Overview;
import com.superapp.invites.InvitesApi.ReceivesInput;
import com.superapp.invites.InvitesApi.Schedule;
import com.superapp.invites.InvitesApi.SplitReview;

/** Admin only because of the path: the ledger rejects everyone else under {@code /api/ledger/admin/**}. */
@RestController
@RequestMapping("/api/ledger/admin/badminton")
class AdminInvitesController {

	private final InvitesService service;

	AdminInvitesController(InvitesService service) {
		this.service = service;
	}

	@GetMapping
	Overview overview() {
		return service.overview();
	}

	@GetMapping("/split")
	SplitReview split(@RequestParam(required = false) LocalDate date, Authentication authentication) {
		return service.splitReview(date, CurrentUser.from(authentication).orElseThrow());
	}

	@PutMapping("/schedule")
	Overview save(@Valid @RequestBody Schedule schedule) {
		return service.save(schedule);
	}

	@PutMapping("/members/{id}")
	Overview receives(@PathVariable UUID id, @Valid @RequestBody ReceivesInput input) {
		return service.setReceives(id, input.receives());
	}

}
