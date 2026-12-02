from django.db.models import Count, Q
from django.db import transaction
from django.http import Http404
from django.utils import timezone
from rest_framework import status
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from users.models import User
from organization.models import Notification
from .models import ImplementationPlanItem, Project, Task, TaskAttachment, TaskComment
from .serializers import (
    ProjectDirectorySerializer,
    ProjectSerializer,
    ImplementationPlanItemSerializer,
    TaskAttachmentSerializer,
    TaskCommentSerializer,
    TaskSerializer,
    UserSummarySerializer,
)


MANAGER_ROLES = {"manager", "department manager", "head of department", "supervisor", "head of technology"}
ADMIN_ROLES = {"superadmin", "admin", "administrator"}
TASK_TRANSITIONS = {
    "To Do": {"In Progress"},
    "In Progress": {"Review"},
    "Review": {"In Progress", "Done"},
    "Done": set(),
}


def role_of(user):
    return (user.role or "").strip().lower()


def is_admin(user):
    return user.is_superuser or role_of(user) in ADMIN_ROLES


def is_department_manager(user):
    role = role_of(user)
    return role in MANAGER_ROLES or role.startswith("head of ")


def project_queryset(user):
    projects = Project.objects.select_related("leader", "created_by").prefetch_related("members")
    if is_admin(user):
        return projects.annotate(
            task_count=Count("tasks", distinct=True),
            completed_task_count=Count("tasks", filter=Q(tasks__status="Done"), distinct=True),
            plan_item_count=Count("implementation_plan", distinct=True),
            completed_plan_item_count=Count(
                "implementation_plan",
                filter=Q(implementation_plan__status="Completed"),
                distinct=True,
            ),
        )
    department_projects = Q(department__iexact=(user.department or "")) & Q(department__gt="")
    if is_department_manager(user):
        visible = department_projects
    else:
        visible = Q(leader=user) | Q(created_by=user) | Q(members=user)
    return projects.filter(visible).distinct().annotate(
        task_count=Count("tasks", distinct=True),
        completed_task_count=Count("tasks", filter=Q(tasks__status="Done"), distinct=True),
        plan_item_count=Count("implementation_plan", distinct=True),
        completed_plan_item_count=Count(
            "implementation_plan",
            filter=Q(implementation_plan__status="Completed"),
            distinct=True,
        ),
    )


def can_manage_project(user, project):
    return is_admin(user) or project.leader_id == user.id or (
        is_department_manager(user) and project.department.casefold() == (user.department or "").casefold()
    )


def is_department_head_for(user, project):
    return (
        role_of(user).startswith("head of ")
        and (user.department or "").strip().casefold() == project.department.strip().casefold()
        and bool(project.department.strip())
    )


def reset_overdue_report_if_needed(instance, previous_status, previous_end_date):
    status_changed = instance.status != previous_status
    end_date_changed = instance.end_date != previous_end_date
    if not (status_changed or end_date_changed):
        return
    if (
        (status_changed and (instance.status == "Completed" or previous_status == "Completed"))
        or (end_date_changed and (instance.end_date is None or instance.end_date >= timezone.localdate()))
    ):
        instance.overdue_reported_at = None
        instance.save(update_fields=["overdue_reported_at"])


def notify_department_heads(instance, notification_type, title, message):
    department = instance.department if isinstance(instance, Project) else instance.project.department
    department_heads = User.objects.filter(
        role__istartswith="head of ",
        department__iexact=department,
        is_active=True,
        is_archived=False,
    )
    for head in department_heads:
        Notification.objects.create(
            recipient=head,
            title=title,
            message=message,
            notification_type=notification_type,
            related_object_id=instance.pk,
        )


def report_overdue_projects(projects, today):
    for candidate in projects.filter(
        end_date__lt=today,
        overdue_reported_at__isnull=True,
    ).exclude(status="Completed"):
        with transaction.atomic():
            project = Project.objects.select_for_update().get(pk=candidate.pk)
            if project.overdue_reported_at or project.status == "Completed" or not project.end_date or project.end_date >= today:
                continue
            if not User.objects.filter(
                role__istartswith="head of ",
                department__iexact=project.department,
                is_active=True,
                is_archived=False,
            ).exists():
                continue
            notify_department_heads(
                project,
                "project_overdue",
                f"Project overdue: {project.name}",
                f"{project.name} was due on {project.end_date} and is still {project.status.lower()}.",
            )
            project.overdue_reported_at = timezone.now()
            project.save(update_fields=["overdue_reported_at"])


def report_overdue_implementation_items(items, today):
    for candidate in items.filter(
        end_date__lt=today,
        overdue_reported_at__isnull=True,
    ).exclude(status="Completed"):
        with transaction.atomic():
            item = ImplementationPlanItem.objects.select_for_update().select_related("project").get(pk=candidate.pk)
            if item.overdue_reported_at or item.status == "Completed" or not item.end_date or item.end_date >= today:
                continue
            if not User.objects.filter(
                role__istartswith="head of ",
                department__iexact=item.project.department,
                is_active=True,
                is_archived=False,
            ).exists():
                continue
            notify_department_heads(
                item,
                "implementation_overdue",
                f"Implementation overdue: {item.item}",
                f"{item.item} in {item.project.name} was due on {item.end_date} and is still {item.status.lower()}.",
            )
            item.overdue_reported_at = timezone.now()
            item.save(update_fields=["overdue_reported_at"])


def get_visible_project(user, project_id):
    try:
        return project_queryset(user).get(pk=project_id)
    except Project.DoesNotExist as exc:
        raise Http404 from exc


def get_visible_task(user, task_id):
    try:
        return Task.objects.select_related("project", "assignee", "created_by").prefetch_related("comments__author", "attachments__uploaded_by").get(
            pk=task_id, project__in=project_queryset(user)
        )
    except Task.DoesNotExist as exc:
        raise Http404 from exc


def get_visible_plan_item(user, item_id):
    try:
        return ImplementationPlanItem.objects.select_related("project", "responsible_person", "created_by").get(
            pk=item_id, project__in=project_queryset(user)
        )
    except ImplementationPlanItem.DoesNotExist as exc:
        raise Http404 from exc


class ImplementationPlanListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = get_visible_project(request.user, project_id)
        items = project.implementation_plan.select_related("responsible_person", "created_by").all()
        return Response(ImplementationPlanItemSerializer(items, many=True).data)

    def post(self, request, project_id):
        project = get_visible_project(request.user, project_id)
        if not can_manage_project(request.user, project):
            return Response({"error": "Only the project leader or department head can manage the implementation plan."}, status=status.HTTP_403_FORBIDDEN)
        serializer = ImplementationPlanItemSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        requested_status = serializer.validated_data.get("status", "Planning")
        if requested_status in {"On Hold", "Completed"} and not is_department_head_for(request.user, project):
            return Response({"error": "Only the department head can set implementation work to On Hold or Completed."}, status=status.HTTP_403_FORBIDDEN)
        responsible_person = serializer.validated_data.get("responsible_person")
        if responsible_person and responsible_person.pk not in set(project.members.values_list("pk", flat=True)) | {project.leader_id}:
            return Response({"error": "The responsible person must be the project leader or a project member."}, status=status.HTTP_400_BAD_REQUEST)
        item = serializer.save(project=project, created_by=request.user)
        return Response(ImplementationPlanItemSerializer(item).data, status=status.HTTP_201_CREATED)


class ImplementationPlanDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, item_id):
        item = get_visible_plan_item(request.user, item_id)
        if not can_manage_project(request.user, item.project):
            return Response({"error": "Only the project leader or department head can manage the implementation plan."}, status=status.HTTP_403_FORBIDDEN)
        serializer = ImplementationPlanItemSerializer(item, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        requested_status = serializer.validated_data.get("status", item.status)
        if requested_status != item.status and requested_status in {"On Hold", "Completed"} and not is_department_head_for(request.user, item.project):
            return Response({"error": "Only the department head can set implementation work to On Hold or Completed."}, status=status.HTTP_403_FORBIDDEN)
        responsible_person = serializer.validated_data.get("responsible_person", item.responsible_person)
        if responsible_person and responsible_person.pk not in set(item.project.members.values_list("pk", flat=True)) | {item.project.leader_id}:
            return Response({"error": "The responsible person must be the project leader or a project member."}, status=status.HTTP_400_BAD_REQUEST)
        previous_status, previous_end_date = item.status, item.end_date
        serializer.save()
        reset_overdue_report_if_needed(item, previous_status, previous_end_date)
        return Response(ImplementationPlanItemSerializer(item).data)

    def delete(self, request, item_id):
        item = get_visible_plan_item(request.user, item_id)
        if not can_manage_project(request.user, item.project):
            return Response({"error": "Only the project leader or department head can manage the implementation plan."}, status=status.HTTP_403_FORBIDDEN)
        item.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        projects = Project.objects.select_related("leader").annotate(
            member_count=Count("members", distinct=True),
            plan_item_count=Count("implementation_plan", distinct=True),
            completed_plan_item_count=Count(
                "implementation_plan",
                filter=Q(implementation_plan__status="Completed"),
                distinct=True,
            ),
        )
        status_filter = request.query_params.get("status")
        if status_filter:
            projects = projects.filter(status=status_filter)
        accessible_project_ids = set(project_queryset(request.user).values_list("pk", flat=True))
        serializer = ProjectDirectorySerializer(
            projects,
            many=True,
            context={"accessible_project_ids": accessible_project_ids, "request": request},
        )
        return Response(serializer.data)

    def post(self, request):
        if not (is_admin(request.user) or is_department_manager(request.user)):
            return Response({"error": "Only department heads and administrators can create projects."}, status=status.HTTP_403_FORBIDDEN)
        department = (request.user.department or "").strip()
        if not department and not is_admin(request.user):
            return Response({"error": "Your department must be set before creating projects."}, status=status.HTTP_400_BAD_REQUEST)
        serializer = ProjectSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        leader = serializer.validated_data["leader"]
        department = department or str(request.data.get("department", "")).strip()
        if not department:
            return Response({"error": "A project department is required."}, status=status.HTTP_400_BAD_REQUEST)
        if serializer.validated_data.get("status", "Planning") in {"On Hold", "Completed"} and not is_department_head_for(request.user, Project(department=department)):
            return Response({"error": "Only the department head can set a project to On Hold or Completed."}, status=status.HTTP_403_FORBIDDEN)
        project = serializer.save(created_by=request.user, department=department)
        project_queryset(request.user)
        return Response(ProjectSerializer(project, context={"request": request}).data, status=status.HTTP_201_CREATED)


class ProjectDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, project_id):
        project = get_visible_project(request.user, project_id)
        return Response(ProjectSerializer(project, context={"request": request}).data)

    def patch(self, request, project_id):
        project = get_visible_project(request.user, project_id)
        if not can_manage_project(request.user, project):
            return Response({"error": "You cannot manage this project."}, status=status.HTTP_403_FORBIDDEN)
        serializer = ProjectSerializer(project, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        requested_status = serializer.validated_data.get("status", project.status)
        if requested_status != project.status and requested_status in {"On Hold", "Completed"} and not is_department_head_for(request.user, project):
            return Response({"error": "Only the department head can set a project to On Hold or Completed."}, status=status.HTTP_403_FORBIDDEN)
        previous_status, previous_end_date = project.status, project.end_date
        serializer.save()
        reset_overdue_report_if_needed(project, previous_status, previous_end_date)
        return Response(ProjectSerializer(project, context={"request": request}).data)


class ProjectMembersView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        users = User.objects.filter(is_active=True, is_archived=False)
        return Response(UserSummarySerializer(users.order_by("first_name", "last_name"), many=True).data)


class TaskListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        tasks = Task.objects.select_related("project", "assignee", "created_by").prefetch_related("comments__author", "attachments__uploaded_by").filter(project__in=project_queryset(request.user))
        for parameter, field in (("project", "project_id"), ("status", "status"), ("priority", "priority"), ("assignee", "assignee_id")):
            value = request.query_params.get(parameter)
            if value:
                tasks = tasks.filter(**{field: value})
        search = request.query_params.get("search", "").strip()
        if search:
            tasks = tasks.filter(Q(title__icontains=search) | Q(description__icontains=search) | Q(tags__icontains=search))
        return Response(TaskSerializer(tasks, many=True, context={"request": request}).data)

    def post(self, request):
        serializer = TaskSerializer(data=request.data, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        project = serializer.validated_data.get("project")
        if not project:
            return Response({"error": "project_id is required."}, status=status.HTTP_400_BAD_REQUEST)
        visible_project = get_visible_project(request.user, project.id)
        if not can_manage_project(request.user, visible_project):
            return Response({"error": "Only the project leader or a department head can create tasks."}, status=status.HTTP_403_FORBIDDEN)
        assignee = serializer.validated_data.get("assignee")
        if assignee and assignee.pk not in set(visible_project.members.values_list("pk", flat=True)) | {visible_project.leader_id}:
            return Response({"error": "Tasks can only be assigned to project members or the project leader."}, status=status.HTTP_400_BAD_REQUEST)
        task = serializer.save(created_by=request.user)
        return Response(TaskSerializer(task, context={"request": request}).data, status=status.HTTP_201_CREATED)


class TaskDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, task_id):
        task = get_visible_task(request.user, task_id)
        return Response(TaskSerializer(task, context={"request": request}).data)

    def patch(self, request, task_id):
        task = get_visible_task(request.user, task_id)
        manager = can_manage_project(request.user, task.project)
        if "project_id" in request.data:
            return Response({"error": "A task cannot be moved to another project."}, status=status.HTTP_400_BAD_REQUEST)
        if not manager:
            if task.assignee_id != request.user.id or set(request.data.keys()) != {"status"}:
                return Response({"error": "You can only update the status of tasks assigned to you."}, status=status.HTTP_403_FORBIDDEN)
        next_status = request.data.get("status")
        if next_status and next_status != task.status and next_status not in TASK_TRANSITIONS.get(task.status, set()):
            return Response({"error": f"A task cannot move from {task.status} to {next_status}."}, status=status.HTTP_400_BAD_REQUEST)
        if task.status == "Review" and next_status == "In Progress" and not manager:
            return Response({"error": "Only the project leader or department head can return a task from review."}, status=status.HTTP_403_FORBIDDEN)
        serializer = TaskSerializer(task, data=request.data, partial=True, context={"request": request})
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        assignee = serializer.validated_data.get("assignee", task.assignee)
        if assignee and assignee.pk not in set(task.project.members.values_list("pk", flat=True)) | {task.project.leader_id}:
            return Response({"error": "Tasks can only be assigned to project members or the project leader."}, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response(TaskSerializer(task, context={"request": request}).data)


class TaskCommentsView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, task_id):
        task = get_visible_task(request.user, task_id)
        serializer = TaskCommentSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        comment = serializer.save(task=task, author=request.user)
        return Response(TaskCommentSerializer(comment).data, status=status.HTTP_201_CREATED)


class TaskAttachmentsView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, task_id):
        task = get_visible_task(request.user, task_id)
        uploaded_file = request.FILES.get("file")
        if not uploaded_file:
            return Response({"error": "A file is required."}, status=status.HTTP_400_BAD_REQUEST)
        attachment = TaskAttachment.objects.create(task=task, uploaded_by=request.user, file=uploaded_file)
        return Response(TaskAttachmentSerializer(attachment, context={"request": request}).data, status=status.HTTP_201_CREATED)


class ProjectCalendarView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        visible_projects = project_queryset(request.user)
        visible_plan_items = ImplementationPlanItem.objects.filter(project__in=visible_projects).select_related("project")
        today = timezone.localdate()
        report_overdue_projects(visible_projects, today)
        report_overdue_implementation_items(visible_plan_items, today)
        projects = visible_projects
        plan_items = visible_plan_items
        start = request.query_params.get("start")
        end = request.query_params.get("end")
        if start:
            projects = projects.filter(Q(start_date__gte=start) | Q(end_date__gte=start) | Q(end_date__isnull=True, start_date__isnull=True))
            plan_items = plan_items.filter(Q(start_date__gte=start) | Q(end_date__gte=start) | Q(start_date__isnull=True, end_date__isnull=True))
        if end:
            projects = projects.filter(Q(start_date__lte=end) | Q(end_date__lte=end) | Q(end_date__isnull=True, start_date__isnull=True))
            plan_items = plan_items.filter(Q(start_date__lte=end) | Q(end_date__lte=end) | Q(start_date__isnull=True, end_date__isnull=True))
        events = []
        for project in projects:
            for kind, event_date in (("project_start", project.start_date), ("project_end", project.end_date)):
                if event_date and not (kind == "project_end" and event_date < today and project.status != "Completed"):
                    events.append({"id": f"project-{project.id}-{kind}", "type": kind, "title": project.name, "date": event_date.isoformat(), "projectId": project.id, "status": project.status})
        for project in visible_projects.filter(end_date__lt=today).exclude(status="Completed"):
            events.append({"id": f"project-{project.id}-overdue", "type": "project_overdue", "title": project.name, "date": today.isoformat(), "dueDate": project.end_date.isoformat(), "projectId": project.id, "status": project.status, "isOverdue": True, "reported": bool(project.overdue_reported_at)})
        for item in plan_items:
            for kind, event_date in (("plan_start", item.start_date), ("plan_end", item.end_date)):
                if event_date and not (kind == "plan_end" and event_date < today and item.status != "Completed"):
                    events.append({"id": f"plan-{item.id}-{kind}", "type": kind, "title": item.item, "date": event_date.isoformat(), "projectId": item.project_id, "planItemId": item.id, "status": item.status})
        for item in visible_plan_items.filter(end_date__lt=today).exclude(status="Completed"):
            events.append({"id": f"plan-{item.id}-overdue", "type": "plan_overdue", "title": item.item, "date": today.isoformat(), "dueDate": item.end_date.isoformat(), "projectId": item.project_id, "planItemId": item.id, "status": item.status, "isOverdue": True, "reported": bool(item.overdue_reported_at)})
        return Response(sorted(events, key=lambda event: (event["date"], event["title"].lower())))


class ProjectGanttView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        projects = project_queryset(request.user).prefetch_related(
            "implementation_plan__responsible_person",
        )
        rows = []
        for project in projects:
            rows.append({
                "id": f"project-{project.id}",
                "projectId": project.id,
                "projectName": project.name,
                "title": project.name,
                "kind": "project",
                "startDate": project.start_date.isoformat() if project.start_date else None,
                "endDate": project.end_date.isoformat() if project.end_date else None,
                "status": project.status,
                "responsiblePerson": None,
                "planItemCount": project.plan_item_count,
                "completedPlanItemCount": project.completed_plan_item_count,
            })
            for item in project.implementation_plan.all():
                rows.append({
                    "id": f"implementation-{item.id}",
                    "projectId": project.id,
                    "projectName": project.name,
                    "title": item.item,
                    "kind": "implementation",
                    "startDate": item.start_date.isoformat() if item.start_date else None,
                    "endDate": item.end_date.isoformat() if item.end_date else None,
                    "status": item.status,
                    "responsiblePersonId": item.responsible_person_id,
                    "responsiblePerson": (
                        f"{item.responsible_person.first_name} {item.responsible_person.last_name}".strip()
                        or item.responsible_person.email
                    ) if item.responsible_person else None,
                })
        return Response(rows)