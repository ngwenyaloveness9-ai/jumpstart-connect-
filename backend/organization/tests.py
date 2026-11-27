from datetime import timedelta

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone

from .models import LeaveRequest, Notification
from .views import advance_overdue_stage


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
