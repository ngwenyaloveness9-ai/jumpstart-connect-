from datetime import date, timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from unittest.mock import patch

from .models import LeaveRequest, Notification
from .views import advance_overdue_stage, business_days_before_leave


class LeaveEscalationReminderTests(TestCase):
	def setUp(self):
		user_model = get_user_model()
		self.employee = user_model.objects.create_user(
			email="employee@example.com",
			password="test-password",
			first_name="Alex",
			last_name="Employee",
			department="Technology",
			role="employee",
		)
		self.head = user_model.objects.create_user(
			email="head@example.com",
			password="test-password",
			first_name="Taylor",
			last_name="Head",
			department="Technology",
			role="head of technology",
		)
		self.other_head = user_model.objects.create_user(
			email="other-head@example.com",
			password="test-password",
			first_name="Jordan",
			last_name="Head",
			department="Finance",
			role="head of finance",
		)
		self.client = APIClient()
		self.client.force_authenticate(user=self.head)
		self.leave_request = LeaveRequest.objects.create(
			employee=self.employee,
			department="Technology",
			leave_type="Annual Leave",
			start_date=timezone.localdate(),
			end_date=timezone.localdate() + timedelta(days=1),
			days=2,
			reason="Family plans",
		)

	def test_reminder_is_sent_once_to_matching_active_department_head(self):
		self.leave_request.stage_changed_at = timezone.now() - timedelta(days=1, minutes=1)
		self.leave_request.save(update_fields=["stage_changed_at"])

		advance_overdue_stage(self.leave_request)
		advance_overdue_stage(self.leave_request)

		self.assertEqual(
			Notification.objects.filter(notification_type="leave_reminder").count(),
			1,
		)
		notification = Notification.objects.get(notification_type="leave_reminder")
		self.assertEqual(notification.recipient, self.head)
		self.assertNotEqual(notification.recipient, self.other_head)
		self.assertIsNotNone(
			LeaveRequest.objects.get(pk=self.leave_request.pk).head_reminder_sent_at
		)

	def test_no_reminder_is_sent_before_one_day(self):
		self.leave_request.stage_changed_at = timezone.now() - timedelta(hours=23)
		self.leave_request.save(update_fields=["stage_changed_at"])

		advance_overdue_stage(self.leave_request)

		self.assertFalse(Notification.objects.filter(notification_type="leave_reminder").exists())

	def test_request_escalates_to_hr_after_two_days_without_late_reminder(self):
		hr = get_user_model().objects.create_user(
			email="hr@example.com",
			password="test-password",
			first_name="Riley",
			last_name="HR",
			department="Human Resources",
			role="hr",
		)
		self.leave_request.stage_changed_at = timezone.now() - timedelta(days=2, minutes=1)
		self.leave_request.save(update_fields=["stage_changed_at"])

		updated = advance_overdue_stage(self.leave_request)

		self.assertEqual(updated.approval_stage, "hr")
		self.assertFalse(Notification.objects.filter(notification_type="leave_reminder").exists())
		self.assertTrue(
			Notification.objects.filter(
				recipient=hr,
				notification_type="leave_escalated",
				related_object_id=self.leave_request.id,
			).exists()
		)

	def test_department_head_can_see_escalated_request_but_cannot_review_it(self):
		self.leave_request.stage_changed_at = timezone.now() - timedelta(days=2, minutes=1)
		self.leave_request.save(update_fields=["stage_changed_at"])

		response = self.client.get("/api/leave/")

		self.assertEqual(response.status_code, 200)
		self.assertEqual(len(response.data), 1)
		self.assertEqual(response.data[0]["approvalStage"], "hr")

		review_response = self.client.patch(
			f"/api/leave/{self.leave_request.id}/",
			{"status": "Approved"},
			format="json",
		)
		self.assertEqual(review_response.status_code, 403)


class LeaveRequestSubmissionTests(TestCase):
	def setUp(self):
		self.employee = get_user_model().objects.create_user(
			email="submitter@example.com",
			password="test-password",
			first_name="Casey",
			last_name="Employee",
			department="Technology",
			role="employee",
		)
		self.client = APIClient()
		self.client.force_authenticate(user=self.employee)

	def submit_leave(self, start_date):
		end_date = start_date + timedelta(days=1)
		return self.client.post(
			"/api/leave/",
			{
				"type": "Annual Leave",
				"startDate": start_date.isoformat(),
				"endDate": end_date.isoformat(),
				"reason": "Personal plans",
			},
			format="multipart",
		)

	def test_leave_can_be_submitted_exactly_four_business_days_in_advance(self):
		today = date(2026, 11, 27)
		start_date = date(2026, 12, 4)
		with patch("organization.views.timezone.localdate", return_value=today):
			response = self.submit_leave(start_date)

		self.assertEqual(response.status_code, 201)
		self.assertEqual(response.data["department"], "Technology")

	def test_weekends_do_not_count_toward_four_business_day_notice(self):
		today = date(2026, 11, 27)
		start_date = date(2026, 12, 3)
		with patch("organization.views.timezone.localdate", return_value=today):
			response = self.submit_leave(start_date)

		self.assertEqual(response.status_code, 400)
		self.assertEqual(
			response.data["error"],
			"Leave must be submitted at least 4 business days before the start date.",
		)

	def test_business_day_count_excludes_submission_and_leave_start_dates(self):
		self.assertEqual(
			business_days_before_leave(date(2026, 12, 4), date(2026, 11, 27)),
			4,
		)
		self.assertEqual(
			business_days_before_leave(date(2026, 12, 3), date(2026, 11, 27)),
			3,
		)
