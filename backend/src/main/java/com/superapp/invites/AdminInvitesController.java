package com.superapp.invites;

import java.util.UUID;

import jakarta.validation.Valid;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.superapp.invites.InvitesApi.Overview;
import com.superapp.invites.InvitesApi.ReceivesInput;
import com.superapp.invites.InvitesApi.Schedule;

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

	@PutMapping("/schedule")
	Overview save(@Valid @RequestBody Schedule schedule) {
		return service.save(schedule);
	}

	@PutMapping("/members/{id}")
	Overview receives(@PathVariable UUID id, @Valid @RequestBody ReceivesInput input) {
		return service.setReceives(id, input.receives());
	}

}
