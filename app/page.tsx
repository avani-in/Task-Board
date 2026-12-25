"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  DragDropContext,
  Droppable,
  Draggable,
  DropResult,
} from "@hello-pangea/dnd";

const COLUMNS = [
  { id: "todo", label: "To Do", color: "bg-blue-200", textColor: "text-blue-800" },
  { id: "in_progress", label: "In Progress", color: "bg-yellow-200", textColor: "text-yellow-800" },
  { id: "in_review", label: "In Review", color: "bg-purple-200", textColor: "text-purple-800" },
  { id: "done", label: "Done", color: "bg-green-200", textColor: "text-green-800" },
];

interface TeamMember {
  id: string;
  name: string;
  color: string;
}

interface Comment {
  id: string;
  task_id: string;
  content: string;
  created_at: string;
}

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_date: string | null;
  assignee_id: string | null;
  created_at: string;
  comment_count?: number;
}

const priorityColors: Record<string, string> = {
  low: "border-l-[6px] border-l-gray-400",
  normal: "border-l-[6px] border-l-cyan-500",
  high: "border-l-[6px] border-l-red-500",
};

function getDueBadge(due_date: string | null) {
  if (!due_date) return null;
  const now = new Date();
  const due = new Date(due_date);
  const diff = Math.ceil(
    (due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diff < 0)
    return (
      <span className="text-xs bg-red-100 text-red-600 px-1.5 py-0.5 rounded">
        Overdue: {due.toLocaleDateString()}
      </span>
    );
  if (diff <= 2)
    return (
      <span className="text-xs bg-orange-100 text-orange-600 px-1.5 py-0.5 rounded">
        Due soon: {due.toLocaleDateString()}
      </span>
    );
  return (
    <span className="text-xs text-black">
      Due: {due.toLocaleDateString()}
    </span>
  );
}

function TaskCard({
  task,
  index,
  onDelete,
  onClick,
  members,
}: {
  task: Task;
  index: number;
  onDelete: (id: string) => void;
  onClick: (task: Task) => void;
  members: TeamMember[];
}) {
  const assignee = members.find((m) => m.id === task.assignee_id);

  return (
    <Draggable draggableId={task.id} index={index}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.draggableProps}
          {...provided.dragHandleProps}
          onClick={() => onClick(task)}
          className={`rounded-lg p-3 mb-2 shadow-sm bg-amber-50 border border-gray-200 group cursor-pointer ${
            priorityColors[task.priority] || priorityColors.normal
          } ${snapshot.isDragging ? "shadow-lg" : ""}`}
        >
          <div className="flex items-start justify-between">
            <p className="text-sm font-bold text-gray-800">{task.title}</p>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(task.id);
              }}
              className="text-gray-400 hover:text-red-400 text-xs opacity-0 group-hover:opacity-100 transition-opacity"
            >
              ✕
            </button>
          </div>
          {task.description && (
            <p className="text-xs text-black mt-1 line-clamp-2">
              {task.description}
            </p>
          )}
          <div className="flex items-center gap-2 mt-2">
            {getDueBadge(task.due_date)}
            <span className="text-xs text-gray-600">
              {(task.comment_count || 0) > 0
                ? `${task.comment_count} comment${task.comment_count === 1 ? "" : "s"}`
                : "Click to comment"}
            </span>
            {assignee && (
              <div
                className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold ml-auto"
                style={{ backgroundColor: assignee.color }}
                title={assignee.name}
              >
                {assignee.name[0].toUpperCase()}
              </div>
            )}
          </div>
        </div>
      )}
    </Draggable>
  );
}

function Column({
  column,
  tasks,
  onDelete,
  onTaskClick,
  members,
}: {
  column: { id: string; label: string; color: string; textColor: string };
  tasks: Task[];
  onDelete: (id: string) => void;
  onTaskClick: (task: Task) => void;
  members: TeamMember[];
}) {
  return (
    <div className={`${column.color} rounded-xl p-3 min-w-[200px] flex-1`}>
      <div className="flex items-center gap-2 mb-3 px-1">
        <h2 className={`font-semibold text-sm ${column.textColor}`}>{column.label}</h2>
        <span className="text-xs text-gray-400 ml-auto">{tasks.length}</span>
      </div>

      <Droppable droppableId={column.id}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.droppableProps}
            className={`min-h-[70vh] rounded-lg transition-colors ${
              snapshot.isDraggingOver ? "bg-gray-200" : ""
            }`}
          >
            {tasks.length === 0 && (
              <p className="text-xs text-gray-400 text-center py-8">
                No tasks
              </p>
            )}
            {tasks.map((task, index) => (
              <TaskCard
                key={task.id}
                task={task}
                index={index}
                onDelete={onDelete}
                onClick={onTaskClick}
                members={members}
              />
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </div>
  );
}

// Task detail panel with comments and assignee
function TaskDetail({
  task,
  onClose,
  members,
  userId,
  onUpdate,
}: {
  task: Task;
  onClose: () => void;
  members: TeamMember[];
  userId: string | null;
  onUpdate: () => void;
}) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [assigneeId, setAssigneeId] = useState(task.assignee_id || "");

  useEffect(() => {
    fetchComments();
  }, [task.id]);

  async function fetchComments() {
    const { data } = await supabase
      .from("comments")
      .select("*")
      .eq("task_id", task.id)
      .order("created_at", { ascending: true });
    setComments(data || []);
  }

  async function addComment() {
    if (!newComment.trim()) return;
    await supabase.from("comments").insert({
      task_id: task.id,
      content: newComment.trim(),
      user_id: userId,
    });
    setNewComment("");
    fetchComments();
  }

  async function saveChanges() {
    await supabase
      .from("tasks")
      .update({ assignee_id: assigneeId || null })
      .eq("id", task.id);
    onUpdate();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-lg shadow-xl max-h-[80vh] flex flex-col">
        <div className="flex items-start justify-between mb-4">
          <h2 className="text-lg font-semibold text-black">{task.title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            ✕
          </button>
        </div>

        {task.description && (
          <p className="text-sm text-gray-600 mb-4">{task.description}</p>
        )}

        {/* Assignee */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Assignee
          </label>
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="border rounded-lg px-3 py-1.5 w-full text-sm text-black"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <button
          onClick={saveChanges}
          className="bg-green-500 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-green-600 mb-4 self-start"
        >
          Save Changes
        </button>

        {/* Comments */}
        <div className="flex-1 overflow-y-auto mb-3">
          <h3 className="text-sm font-medium text-gray-700 mb-2">Comments</h3>
          {comments.length === 0 && (
            <p className="text-xs text-gray-400">No comments yet</p>
          )}
          {comments.map((c) => (
            <div key={c.id} className="bg-gray-50 rounded-lg p-2 mb-2">
              <p className="text-sm text-gray-800">{c.content}</p>
              <p className="text-xs text-gray-400 mt-1">
                {new Date(c.created_at).toLocaleString()}
              </p>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Write a comment..."
            className="border rounded-lg px-3 py-1.5 text-sm text-black flex-1 focus:outline-none focus:ring-2 focus:ring-blue-300"
            onKeyDown={(e) => {
              if (e.key === "Enter") addComment();
            }}
          />
          <button
            onClick={addComment}
            className="bg-blue-500 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-blue-600"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

// Team members panel
function TeamPanel({
  members,
  onClose,
  userId,
  onUpdate,
}: {
  members: TeamMember[];
  onClose: () => void;
  userId: string | null;
  onUpdate: () => void;
}) {
  const [name, setName] = useState("");
  const [color, setColor] = useState("#3b82f6");

  async function addMember() {
    if (!name.trim()) return;
    await supabase.from("team_members").insert({
      name: name.trim(),
      color,
      user_id: userId,
    });
    setName("");
    onUpdate();
  }

  async function removeMember(id: string) {
    await supabase.from("team_members").delete().eq("id", id);
    onUpdate();
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-xl p-6 w-full max-w-sm shadow-xl">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-black">Team Members</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            ✕
          </button>
        </div>

        <div className="space-y-2 mb-4">
          {members.length === 0 && (
            <p className="text-xs text-gray-400">No team members yet</p>
          )}
          {members.map((m) => (
            <div key={m.id} className="flex items-center gap-2">
              <div
                className="w-6 h-6 rounded-full flex items-center justify-center text-white text-xs font-bold"
                style={{ backgroundColor: m.color }}
              >
                {m.name[0].toUpperCase()}
              </div>
              <span className="text-sm text-gray-800 flex-1">{m.name}</span>
              <button
                onClick={() => removeMember(m.id)}
                className="text-xs text-gray-400 hover:text-red-400"
              >
                ✕
              </button>
            </div>
          ))}
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name"
            className="border rounded-lg px-3 py-1.5 text-sm text-black flex-1 focus:outline-none focus:ring-2 focus:ring-blue-300"
            onKeyDown={(e) => {
              if (e.key === "Enter") addMember();
            }}
          />
          <input
            type="color"
            value={color}
            onChange={(e) => setColor(e.target.value)}
            className="w-9 h-9 rounded border cursor-pointer"
          />
          <button
            onClick={addMember}
            className="bg-blue-500 text-white px-3 py-1.5 rounded-lg text-sm hover:bg-blue-600"
          >
            Add
          </button>
        </div>
      </div>
    </div>
  );
}

function NewTaskModal({
  onClose,
  onCreated,
  userId,
  members,
}: {
  onClose: () => void;
  onCreated: () => void;
  userId: string | null;
  members: TeamMember[];
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState("normal");
  const [dueDate, setDueDate] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;

    setSaving(true);
    const { error } = await supabase.from("tasks").insert({
      title: title.trim(),
      description: description.trim() || null,
      priority,
      due_date: dueDate || null,
      status: "todo",
      user_id: userId,
      assignee_id: assigneeId || null,
    });

    if (error) {
      console.error(error);
      alert("Failed to create task");
    } else {
      onCreated();
      onClose();
    }
    setSaving(false);
  }

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl"
      >
        <h2 className="text-lg font-semibold mb-4 text-black">New Task</h2>

        <label className="block text-sm font-medium text-gray-700 mb-1">
          Title *
        </label>
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          className="border rounded-lg px-3 py-2 w-full text-sm text-black mb-3 focus:outline-none focus:ring-2 focus:ring-blue-300"
          autoFocus
        />

        <label className="block text-sm font-medium text-gray-700 mb-1">
          Description
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          className="border rounded-lg px-3 py-2 w-full text-sm text-black mb-3 focus:outline-none focus:ring-2 focus:ring-blue-300"
        />

        <div className="flex gap-3 mb-3">
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Priority
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="border rounded-lg px-3 py-2 w-full text-sm text-black"
            >
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="flex-1">
            <label className="block text-sm font-medium text-gray-700 mb-1">
              Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="border rounded-lg px-3 py-2 w-full text-sm text-black"
            />
          </div>
        </div>

        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Assignee
          </label>
          <select
            value={assigneeId}
            onChange={(e) => setAssigneeId(e.target.value)}
            className="border rounded-lg px-3 py-2 w-full text-sm text-black"
          >
            <option value="">Unassigned</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm text-gray-600 hover:text-gray-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || !title.trim()}
            className="bg-blue-500 text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-blue-600 disabled:opacity-50"
          >
            {saving ? "Creating..." : "Create Task"}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function Home() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showTeam, setShowTeam] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [search, setSearch] = useState("");
  const [userId, setUserId] = useState<string | null>(null);

  useEffect(() => {
    async function init() {
      let {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        const { data } = await supabase.auth.signInAnonymously();
        session = data.session;
      }
      setUserId(session?.user?.id || null);
      fetchTasks();
      fetchMembers();
    }
    init();
  }, []);

  async function fetchTasks() {
    setLoading(true);
    const { data, error } = await supabase
      .from("tasks")
      .select("*, comments(count)")
      .order("created_at", { ascending: true });

    if (error) {
      console.error(error);
    } else {
      const tasksWithCounts = (data || []).map((t: any) => ({
        ...t,
        comment_count: t.comments?.[0]?.count || 0,
      }));
      setTasks(tasksWithCounts);
    }
    setLoading(false);
  }

  async function fetchMembers() {
    const { data } = await supabase
      .from("team_members")
      .select("*")
      .order("created_at", { ascending: true });
    setMembers(data || []);
  }

  async function handleDragEnd(result: DropResult) {
    const { draggableId, destination } = result;
    if (!destination) return;

    const newStatus = destination.droppableId;

    setTasks((prev) =>
      prev.map((t) => (t.id === draggableId ? { ...t, status: newStatus } : t))
    );

    const { error } = await supabase
      .from("tasks")
      .update({ status: newStatus })
      .eq("id", draggableId);

    if (error) {
      console.error(error);
      fetchTasks();
    }
  }

  async function deleteTask(id: string) {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    await supabase.from("tasks").delete().eq("id", id);
  }

  const filteredTasks = tasks.filter((t) =>
    t.title.toLowerCase().includes(search.toLowerCase())
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <p className="text-gray-500">Loading your board...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-100 via-blue-50 to-indigo-100">
      <header className="bg-white border-b px-6 py-4">
        <h1 className="text-3xl font-bold text-gray-800 text-center mb-3">Task Board</h1>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4 text-sm text-gray-500">
            <span className="font-medium text-gray-700">Task Priority:</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-gray-400 inline-block"></span> Low</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-cyan-500 inline-block"></span> Normal</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded-sm bg-red-500 inline-block"></span> High</span>
          </div>
          <div className="flex items-center gap-3">
          <input
            type="text"
            placeholder="Search tasks..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="border rounded-lg px-3 py-1.5 text-sm text-black w-48 focus:outline-none focus:ring-2 focus:ring-blue-300"
          />
          <button
            onClick={() => setShowTeam(true)}
            className="bg-indigo-500 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-indigo-600"
          >
            Create/Edit Team
          </button>
          <button
            onClick={() => setShowModal(true)}
            className="bg-blue-500 text-white px-4 py-1.5 rounded-lg text-sm font-medium hover:bg-blue-600"
          >
            + New Task
          </button>
          </div>
        </div>
      </header>

      <DragDropContext onDragEnd={handleDragEnd}>
        <div className="flex gap-4 p-6 overflow-x-auto">
          {COLUMNS.map((col) => (
            <Column
              key={col.id}
              column={col}
              tasks={filteredTasks.filter((t) => t.status === col.id)}
              onDelete={deleteTask}
              onTaskClick={setSelectedTask}
              members={members}
            />
          ))}
        </div>
      </DragDropContext>

      {showModal && (
        <NewTaskModal
          onClose={() => setShowModal(false)}
          onCreated={fetchTasks}
          userId={userId}
          members={members}
        />
      )}

      {showTeam && (
        <TeamPanel
          members={members}
          onClose={() => setShowTeam(false)}
          userId={userId}
          onUpdate={fetchMembers}
        />
      )}

      {selectedTask && (
        <TaskDetail
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          members={members}
          userId={userId}
          onUpdate={fetchTasks}
        />
      )}
    </div>
  );
}
