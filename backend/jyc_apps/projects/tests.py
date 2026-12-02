from datetime import timedelta

from django.utils import timezone
from rest_framework.test import APITestCase

from users.models import User
from organization.models import Notification
from .models import ImplementationPlanItem, Project, Task


class ProjectWorkflowTests(APITestCase):
    def setUp(self):
        self.manager = User.objects.create_user(
            email="manager@example.test",
            password="test-password",
            first_name="Department",
            last_name="Lead",
            department="Planning",
            role="manager",
            is_first_login=False,
            otp_verified=True,
        )
        self.member = User.objects.create_user(
            email="member@example.test",
            password="test-password",
            first_name="Project",
            last_name="Member",
            department="Planning",
            role="employee",
            is_first_login=False,
            otp_verified=True,
        )
        self.outsider = User.objects.create_user(
            email="outsider@example.test",
            password="test-password",
            first_name="Other",
            last_name="Department",
            department="Finance",
            role="employee",
            is_first_login=False,
            otp_verified=True,
        )
        self.project = Project.objects.create(
            name="Planning refresh",
            department="Planning",
            created_by=self.manager,
            leader=self.manager,
        )
        self.project.members.add(self.member)
        self.task = Task.objects.create(
            project=self.project,
            title="Prepare review",
            assignee=self.member,
            created_by=self.manager,
        )

    def test_project_visibility_is_limited_to_department_or_membership(self):
        self.client.force_authenticate(self.member)
        response = self.client.get("/api/projects/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data], [self.project.id])
        project_summary = next(item for item in response.data if item["id"] == self.project.id)
        self.assertEqual(project_summary["member_count"], 1)
        self.assertFalse(project_summary["can_set_head_status"])

        self.client.force_authenticate(self.outsider)
        response = self.client.get(f"/api/project-tasks/{self.task.id}/")
        self.assertEqual(response.status_code, 404)

    def test_project_directory_lists_summaries_for_all_users(self):
        other_project = Project.objects.create(
            name="Finance upgrade",
            description="Replace the finance reporting system",
            department="Finance",
            status="Planning",
            created_by=self.outsider,
            leader=self.outsider,
        )
        ImplementationPlanItem.objects.create(
            project=other_project,
            item="Complete finance migration",
            status="Completed",
            created_by=self.outsider,
        )
        self.client.force_authenticate(self.member)
        response = self.client.get("/api/projects/")
        self.assertEqual(response.status_code, 200)
        summaries = {item["id"]: item for item in response.data}
        self.assertIn(other_project.id, summaries)
        self.assertEqual(summaries[other_project.id]["description"], "Replace the finance reporting system")
        self.assertEqual(summaries[other_project.id]["status"], "Planning")
        self.assertEqual(summaries[other_project.id]["member_count"], 0)
        self.assertFalse(summaries[other_project.id]["can_set_head_status"])
        self.assertFalse(summaries[other_project.id]["can_access"])
        self.assertIsNone(summaries[other_project.id]["completed_plan_item_count"])

        self.client.force_authenticate(self.outsider)
        detail_response = self.client.get(f"/api/projects/{self.project.id}/")
        self.assertEqual(detail_response.status_code, 404)

    def test_task_status_follows_review_workflow(self):
        self.client.force_authenticate(self.member)
        self.assertEqual(self.client.patch(f"/api/project-tasks/{self.task.id}/", {"status": "Done"}).status_code, 400)
        self.assertEqual(self.client.patch(f"/api/project-tasks/{self.task.id}/", {"status": "In Progress"}).status_code, 200)
        self.assertEqual(self.client.patch(f"/api/project-tasks/{self.task.id}/", {"status": "Review"}).status_code, 200)
        self.assertEqual(self.client.patch(f"/api/project-tasks/{self.task.id}/", {"status": "In Progress"}).status_code, 403)

        self.client.force_authenticate(self.manager)
        response = self.client.patch(f"/api/project-tasks/{self.task.id}/", {"status": "In Progress"})
        self.assertEqual(response.status_code, 200)

    def test_task_cannot_be_moved_between_projects(self):
        self.client.force_authenticate(self.manager)
        other_project = Project.objects.create(
            name="Second project",
            department="Planning",
            created_by=self.manager,
            leader=self.manager,
        )
        response = self.client.patch(f"/api/project-tasks/{self.task.id}/", {"project_id": other_project.id})
        self.assertEqual(response.status_code, 400)

    def test_only_department_head_can_mark_project_or_implementation_completed(self):
        self.manager.department = "Technology"
        self.manager.save(update_fields=["department"])
        department_head = User.objects.create_user(
            email="technology-head@example.test",
            password="test-pass-123",
            first_name="Technology",
            last_name="Head",
            department="Technology",
            role="head of technology",
            is_first_login=False,
            otp_verified=True,
        )
        project = Project.objects.create(
            name="Member-led project",
            department="Technology",
            created_by=self.manager,
            leader=self.member,
        )
        project.members.add(self.manager)
        item = ImplementationPlanItem.objects.create(
            project=project,
            item="Install filtration unit",
            created_by=self.manager,
        )

        self.client.force_authenticate(self.member)
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "Completed"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "Completed"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "On Hold"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "On Hold"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "In Progress"}).status_code,
            200,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "In Progress"}).status_code,
            200,
        )

        self.client.force_authenticate(self.manager)
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "Completed"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "Completed"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "On Hold"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "On Hold"}).status_code,
            403,
        )

        administrator = User.objects.create_user(
            email="admin@example.test",
            password="test-pass-123",
            first_name="System",
            last_name="Admin",
            department="Planning",
            role="superadmin",
            is_superuser=True,
            is_staff=True,
            is_first_login=False,
            otp_verified=True,
        )
        self.client.force_authenticate(administrator)
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "Completed"}).status_code,
            403,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "Completed"}).status_code,
            403,
        )

        self.client.force_authenticate(department_head)
        head_summary = next(
            item
            for item in self.client.get("/api/projects/").data
            if item["id"] == project.id
        )
        self.assertTrue(head_summary["can_set_head_status"])
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "On Hold"}).status_code,
            200,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "On Hold"}).status_code,
            200,
        )
        self.assertEqual(
            self.client.patch(f"/api/projects/{project.id}/", {"status": "Completed"}).status_code,
            200,
        )
        self.assertEqual(
            self.client.patch(f"/api/implementation-plan/{item.id}/", {"status": "Completed"}).status_code,
            200,
        )

    def test_calendar_flags_overdue_work_and_reports_once_to_department_head(self):
        department_head = User.objects.create_user(
            email="technology-head@example.test",
            password="test-pass-123",
            first_name="Technology",
            last_name="Head",
            department=self.project.department,
            role="head of technology",
            is_first_login=False,
            otp_verified=True,
        )
        overdue_date = timezone.localdate() - timedelta(days=1)
        self.project.end_date = overdue_date
        self.project.save(update_fields=["end_date"])
        item = ImplementationPlanItem.objects.create(
            project=self.project,
            item="Install filtration unit",
            end_date=overdue_date,
            status="In Progress",
            created_by=self.manager,
        )

        self.client.force_authenticate(self.member)
        first_response = self.client.get("/api/project-calendar/")
        self.assertEqual(first_response.status_code, 200)
        flagged = {event["type"]: event for event in first_response.data if event["isOverdue"]}
        self.assertIn("project_overdue", flagged)
        self.assertIn("plan_overdue", flagged)
        self.assertEqual(flagged["plan_overdue"]["planItemId"], item.id)
        self.assertTrue(flagged["project_overdue"]["reported"])
        self.assertTrue(flagged["plan_overdue"]["reported"])
        self.assertEqual(
            Notification.objects.filter(
                recipient=department_head,
                notification_type__in=["project_overdue", "implementation_overdue"],
            ).count(),
            2,
        )

        self.client.get("/api/project-calendar/")
        self.assertEqual(
            Notification.objects.filter(
                recipient=department_head,
                notification_type__in=["project_overdue", "implementation_overdue"],
            ).count(),
            2,
        )

    def test_gantt_endpoint_returns_accessible_projects_and_implementation_items(self):
        item = ImplementationPlanItem.objects.create(
            project=self.project,
            item="Install filtration unit",
            start_date="2026-10-20",
            end_date="2026-10-25",
            status="In Progress",
            responsible_person=self.member,
            created_by=self.manager,
        )
        ImplementationPlanItem.objects.create(
            project=self.project,
            item="Complete site survey",
            status="Completed",
            created_by=self.manager,
        )
        self.client.force_authenticate(self.member)
        response = self.client.get("/api/project-gantt/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.data), 3)
        project_row = response.data[0]
        self.assertEqual(project_row["kind"], "project")
        self.assertEqual(project_row["projectId"], self.project.id)
        self.assertEqual(project_row["planItemCount"], 2)
        self.assertEqual(project_row["completedPlanItemCount"], 1)
        implementation_row = next(
            row for row in response.data
            if row["id"] == f"implementation-{item.id}"
        )
        self.assertEqual(implementation_row["kind"], "implementation")
        self.assertEqual(implementation_row["responsiblePersonId"], self.member.id)
        self.assertEqual(implementation_row["responsiblePerson"], "Project Member")

        project_summary = next(
            project for project in self.client.get("/api/projects/").data
            if project["id"] == self.project.id
        )
        self.assertEqual(project_summary["plan_item_count"], 2)
        self.assertEqual(project_summary["completed_plan_item_count"], 1)

        self.client.force_authenticate(self.outsider)
        self.assertEqual(self.client.get("/api/project-gantt/").data, [])

    def test_department_manager_can_create_project_and_assign_task(self):
        self.client.force_authenticate(self.manager)
        project_response = self.client.post("/api/projects/", {
            "name": "Quarterly planning",
            "description": "Planning department delivery work",
            "start_date": "2026-10-15",
            "end_date": "2026-12-15",
            "status": "Planning",
            "leader_id": self.manager.id,
            "member_ids": [self.member.id],
        }, format="json")
        self.assertEqual(project_response.status_code, 201, project_response.data)

        task_response = self.client.post("/api/project-tasks/", {
            "project_id": project_response.data["id"],
            "title": "Prepare delivery schedule",
            "priority": "High",
            "assignee_id": self.member.id,
            "tags": ["planning", "october"],
        }, format="json")
        self.assertEqual(task_response.status_code, 201, task_response.data)
        self.assertEqual(task_response.data["assignee"]["id"], self.member.id)

    def test_manager_can_select_cross_department_leader_and_members(self):
        self.client.force_authenticate(self.manager)
        people_response = self.client.get("/api/projects/members/")
        self.assertEqual(people_response.status_code, 200)
        self.assertIn(self.outsider.id, [person["id"] for person in people_response.data])

        project_response = self.client.post("/api/projects/", {
            "name": "Cross-team initiative",
            "department": "Planning",
            "leader_id": self.outsider.id,
            "member_ids": [self.member.id, self.outsider.id],
        }, format="json")
        self.assertEqual(project_response.status_code, 201, project_response.data)
        self.assertEqual(project_response.data["leader"]["id"], self.outsider.id)
        self.assertEqual({member["id"] for member in project_response.data["members"]}, {self.member.id, self.outsider.id})

    def test_project_leader_can_manage_implementation_plan(self):
        self.client.force_authenticate(self.manager)
        create_response = self.client.post(f"/api/projects/{self.project.id}/implementation-plan/", {
            "item": "Install filtration unit",
            "description": "Install and test the pilot unit",
            "start_date": "2026-10-20",
            "end_date": "2026-10-25",
            "responsible_person_id": self.member.id,
            "status": "In Progress",
        }, format="json")
        self.assertEqual(create_response.status_code, 201, create_response.data)
        self.assertEqual(create_response.data["responsible_person"]["id"], self.member.id)

        row_id = create_response.data["id"]
        department_head = User.objects.create_user(
            email="technology-head@example.test",
            password="test-pass-123",
            first_name="Technology",
            last_name="Head",
            department="Planning",
            role="head of technology",
            is_first_login=False,
            otp_verified=True,
        )
        self.client.force_authenticate(department_head)
        update_response = self.client.patch(f"/api/implementation-plan/{row_id}/", {"status": "Completed"}, format="json")
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["status"], "Completed")

        calendar_response = self.client.get("/api/project-calendar/?start=2026-10-01&end=2026-10-31")
        self.assertEqual(calendar_response.status_code, 200)
        self.assertIn("plan_start", [event["type"] for event in calendar_response.data])
        self.assertIn("plan_end", [event["type"] for event in calendar_response.data])

    def test_implementation_plan_rejects_non_member_responsible_person_and_bad_dates(self):
        self.client.force_authenticate(self.manager)
        non_member_response = self.client.post(f"/api/projects/{self.project.id}/implementation-plan/", {
            "item": "Review budget",
            "responsible_person_id": self.outsider.id,
        }, format="json")
        self.assertEqual(non_member_response.status_code, 400)

        date_response = self.client.post(f"/api/projects/{self.project.id}/implementation-plan/", {
            "item": "Review budget",
            "start_date": "2026-10-25",
            "end_date": "2026-10-20",
        }, format="json")
        self.assertEqual(date_response.status_code, 400)

    def test_project_member_cannot_edit_implementation_plan(self):
        row = ImplementationPlanItem.objects.create(
            project=self.project,
            item="Prepare materials",
            created_by=self.manager,
        )
        self.client.force_authenticate(self.member)
        response = self.client.patch(f"/api/implementation-plan/{row.id}/", {"status": "Completed"}, format="json")
        self.assertEqual(response.status_code, 403)