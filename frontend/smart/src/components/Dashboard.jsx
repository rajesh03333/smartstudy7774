import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { FaUserCircle } from "react-icons/fa";
import { useNavigate, useParams } from "react-router-dom";
import {
  addDays,
  addMonths,
  format,
  isSameDay,
  startOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  subDays,
  subMonths,
} from "date-fns";
import { isBefore, isAfter } from "date-fns";
import StudySessionTimer from "./StudySessionTimer";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const parseLocalDate = (value) => {
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
};

const parseDateKey = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = parseLocalDate(value);
  return format(date, "yyyy-MM-dd") === value ? date : null;
};

const formatSessionDuration = (seconds) => {
  const totalSeconds = Math.max(0, Math.floor(seconds || 0));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const remainder = String(totalSeconds % 60).padStart(2, "0");
  return `${hours}:${minutes}:${remainder}`;
};

const normalizeTasks = (tasks, fallbackDate) =>
  tasks.map((task) => ({
    task: task.topic || task.task || "",
    subject: task.subject || "",
    hours: Number(task.duration ?? task.hours ?? 0),
    taskId: task._id || task.id || null,
    scheduledDate: String(task.scheduledDate || fallbackDate).slice(0, 10),
  }));

const normalizeScheduleTasks = (schedule, fallbackDate) => {
  const savedTasks = Array.isArray(schedule.tasks) ? schedule.tasks : [];
  const normalizedSavedTasks = normalizeTasks(savedTasks, fallbackDate);
  const legacyAiTasks = !savedTasks.length && schedule.aiPlan && typeof schedule.aiPlan === "object"
    ? Object.entries(schedule.aiPlan).flatMap(([date, tasks]) =>
        Array.isArray(tasks)
          ? tasks.map((task) => ({ ...task, scheduledDate: date }))
          : []
      )
    : [];
  const tasks = normalizedSavedTasks.length
    ? normalizedSavedTasks
    : normalizeTasks(legacyAiTasks, fallbackDate);
  const legacyManualTasks = !tasks.length && Array.isArray(schedule.manual?.subjectPlans)
    ? normalizeTasks(
        schedule.manual.subjectPlans.map((task, index) => ({
          ...task,
          id: `legacy-${index}`,
        })),
        schedule.startDate
      )
    : [];

  return { tasks, legacyManualTasks };
};

const saveProgressToBackend = async (
  dateKey,
  percentComplete,
  completedTaskIndices,
  completedTaskIds,
  studyPlanId
) => {
  try {
    const response = await fetch("http://localhost:5000/progress", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${localStorage.getItem("token")}`,
      },
      body: JSON.stringify({
        dateKey,
        percentageCompleted: percentComplete,
        completedTaskIndices,
        completedTaskIds,
        studyPlanId,
      }),
    });

    if (!response.ok) throw new Error("Failed to save progress");

    return true;
  } catch (err) {
    console.error("❌ Save error:", err);
    return false;
  }
};

const Dashboard = () => {
  const navigate = useNavigate();
  const { scheduleId } = useParams();
  const [userName, setUserName] = useState("");
  const [examName, setExamName] = useState("");
  const [examDate, setExamDate] = useState(new Date());
  const [startDate, setStartDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(startOfDay(new Date()));
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(new Date()));
  const [scheduleTasks, setScheduleTasks] = useState([]);
  const [legacyManualTasks, setLegacyManualTasks] = useState([]);
  const [todayTasks, setTodayTasks] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [sessionHistory, setSessionHistory] = useState([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState(false);
  const [sessionHistoryError, setSessionHistoryError] = useState("");
  const [historyRange, setHistoryRange] = useState({
    from: format(subDays(new Date(), 6), "yyyy-MM-dd"),
    to: format(new Date(), "yyyy-MM-dd"),
  });
  const [historySessions, setHistorySessions] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsView, setAnalyticsView] = useState("daily");
  const [analyticsRefreshKey, setAnalyticsRefreshKey] = useState(0);
  const [rescheduleTask, setRescheduleTask] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState("");
  const [rescheduleError, setRescheduleError] = useState("");
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [isSessionLoading, setIsSessionLoading] = useState(true);
  const [isSessionBusy, setIsSessionBusy] = useState(false);
  const [sessionError, setSessionError] = useState("");
  const [completionMap, setCompletionMap] = useState({});
  const [studyPlanId, setStudyPlanId] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);
  const [quote, setQuote] = useState("");
  const [hasRestoredProgress, setHasRestoredProgress] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);

  const [showChat, setShowChat] = useState(false);
  const [aiQuestion, setAiQuestion] = useState("");
  const [aiAnswer, setAiAnswer] = useState("");
  const [isAsking, setIsAsking] = useState(false);
  const profileMenuRef = useRef(null);
  const fetchRequestRef = useRef(0);

  const handleAskAI = async () => {
  if (!aiQuestion.trim()) return;
  setIsAsking(true);

  const startTime = performance.now(); // ⏱ start latency

 try {
  const response = await fetch("http://localhost:5000/askAI", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${localStorage.getItem("token")}`,
    },
    body: JSON.stringify({ question: aiQuestion }),
  });

  const data = await response.json();

  const endTime = performance.now();
  const latencyMs = Math.round(endTime - startTime);

  const finalAnswer =
    typeof data.answer === "string" && data.answer.trim().length > 0
      ? data.answer.trim()
      : "I couldn’t generate a clear answer, but feel free to rephrase your question.";

  setAiAnswer(`${finalAnswer}\n\n⏱ ${latencyMs} ms`);
  setAiQuestion(""); // Clear the question after getting an answer
} catch {
  setAiAnswer(
    "Something went wrong while contacting the AI. Please try again in a moment."
  );
} finally {
  setIsAsking(false);
}
  }



  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(event.target)
      ) {
        setShowProfileMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  const handleLogout = () => {
    localStorage.clear();
    navigate("/");
  };

  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => format(today, "yyyy-MM-dd"), [today]);
  const selectedDateKey = format(selectedDate, "yyyy-MM-dd");
  const sessionScheduleId = scheduleId || studyPlanId;
  const daysLeft = Math.ceil((examDate - today) / (1000 * 60 * 60 * 24));

  const selectDate = useCallback((date) => {
    const normalizedDate = startOfDay(date);
    setSelectedDate(normalizedDate);
    setCalendarMonth(startOfMonth(normalizedDate));
    setActiveSession(null);
    setIsSessionLoading(true);
    const search = new URLSearchParams(window.location.search);
    search.set("date", format(normalizedDate, "yyyy-MM-dd"));
    navigate(`${window.location.pathname}?${search.toString()}`, { replace: true });
  }, [navigate]);

  const quotes = useMemo(() => [
    "Success is no accident. It is hard work and perseverance.",
    "Push yourself, because no one else is going to do it for you.",
    "Don't watch the clock; do what it does. Keep going.",
    "The future depends on what you do today.",
    "Believe you can and you're halfway there.",
    "Dream bigger. Do bigger.",
    "Great things never come from comfort zones.",
    "It always seems impossible until it's done.",
    "Success doesn’t come from what you do occasionally, it comes from what you do consistently.",
    "Work hard in silence, let your success make the noise.",
    "Discipline is the bridge between goals and accomplishment.",
    "The secret of getting ahead is getting started.",
    "You don’t have to be great to start, but you have to start to be great.",
    "Wake up with determination. Go to bed with satisfaction.",
    "Little things make big days.",
    "Doubt kills more dreams than failure ever will.",
    "Stay positive. Work hard. Make it happen.",
    "If it’s important to you, you’ll find a way. If not, you’ll find an excuse.",
    "Success is the sum of small efforts, repeated day in and day out.",
    "Don’t limit your challenges. Challenge your limits.",
  ], []);

  const toCamelCase = (str) => {
    if (!str) return "";
    return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
  };

  const fetchAllData = useCallback(async () => {
    const requestId = fetchRequestRef.current + 1;
    fetchRequestRef.current = requestId;
    setIsLoading(true);
    setHasError(false);
    setHasRestoredProgress(false);
    const token = localStorage.getItem("token");

    try {
      let dashboardData;
      let tasksForSchedule = [];
      let manualTasksForEveryDay = [];
      let schedule = null;
      if (scheduleId) {
        const scheduleRes = await fetch(`http://localhost:5000/api/schedules/${scheduleId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const scheduleResponse = await scheduleRes.json();
        if (!scheduleRes.ok) throw new Error(scheduleResponse.error || "Schedule fetch failed");
        schedule = scheduleResponse.schedule;
        dashboardData = {
          name: schedule.user?.name || "",
          examName: schedule.name || schedule.examName,
          examDate: schedule.endDate || schedule.examDate,
          startDate: schedule.startDate,
          subjects: schedule.subjects || [],
          completionMap: {},
          studyPlanId: schedule._id,
        };
      } else {
        const dashboardRes = await fetch("http://localhost:5000/dashboard/data", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!dashboardRes.ok) throw new Error("Dashboard fetch failed");
        dashboardData = await dashboardRes.json();
        if (dashboardData.studyPlanId) {
          const scheduleRes = await fetch(
            `http://localhost:5000/api/schedules/${dashboardData.studyPlanId}`,
            { headers: { Authorization: `Bearer ${token}` } }
          );
          const scheduleResponse = await scheduleRes.json();
          if (!scheduleRes.ok) throw new Error(scheduleResponse.error || "Schedule fetch failed");
          schedule = scheduleResponse.schedule;
        }
      }
      if (schedule) {
        const normalizedSchedule = normalizeScheduleTasks(schedule, todayKey);
        tasksForSchedule = normalizedSchedule.tasks;
        manualTasksForEveryDay = normalizedSchedule.legacyManualTasks;
      } else {
        tasksForSchedule = normalizeTasks(dashboardData.todayTasks || [], todayKey);
      }
      if (requestId !== fetchRequestRef.current) return;
      setUserName(dashboardData.name);
      setExamName(dashboardData.examName);
      const requestedDate = parseDateKey(new URLSearchParams(window.location.search).get("date"));
      const initialDate = requestedDate || (scheduleId
        ? parseLocalDate(dashboardData.startDate || todayKey)
        : parseLocalDate(todayKey));
      setExamDate(parseLocalDate(dashboardData.examDate || todayKey));
      setStartDate(parseLocalDate(dashboardData.startDate || todayKey));
      setSelectedDate(startOfDay(initialDate));
      setCalendarMonth(startOfMonth(initialDate));
      setScheduleTasks(tasksForSchedule);
      setLegacyManualTasks(manualTasksForEveryDay);
      setCompletionMap(dashboardData.completionMap || {});
      setStudyPlanId(dashboardData.studyPlanId);
    } catch (err) {
      if (requestId !== fetchRequestRef.current) return;
      console.error("❌ Fetch error:", err);
      setHasError(true);
    } finally {
      if (requestId === fetchRequestRef.current) setIsLoading(false);
    }
  }, [scheduleId, todayKey]);

  const selectedTasks = useMemo(() => {
    const datedTasks = scheduleTasks.filter((task) => task.scheduledDate === selectedDateKey);
    if (scheduleTasks.length || !legacyManualTasks.length) return datedTasks;

    const firstScheduleDate = format(startDate, "yyyy-MM-dd");
    const lastScheduleDate = format(examDate, "yyyy-MM-dd");
    if (selectedDateKey < firstScheduleDate || selectedDateKey > lastScheduleDate) return [];
    return legacyManualTasks.map((task) => ({
      ...task,
      scheduledDate: selectedDateKey,
    }));
  }, [scheduleTasks, selectedDateKey, legacyManualTasks, startDate, examDate]);

  useEffect(() => {
    fetchAllData();
    setQuote(quotes[Math.floor(Math.random() * quotes.length)]);
  }, [fetchAllData, quotes]);

  useEffect(() => {
    if (!sessionScheduleId) {
      setActiveSession(null);
      setIsSessionLoading(false);
      return undefined;
    }

    let active = true;
    setIsSessionLoading(true);
    setActiveSession(null);
    setSessionError("");

    const fetchActiveSession = async () => {
      try {
        const response = await fetch(
          `http://localhost:5000/api/sessions/active?date=${selectedDateKey}&scheduleId=${sessionScheduleId}`,
          {
          headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
          }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not restore study session");
        if (active) {
          setActiveSession(data.session ? { ...data.session, receivedAt: Date.now() } : null);
        }
      } catch (error) {
        if (active) setSessionError(error.message);
      } finally {
        if (active) setIsSessionLoading(false);
      }
    };

    fetchActiveSession();
    return () => {
      active = false;
    };
  }, [sessionScheduleId, selectedDateKey]);

  useEffect(() => {
    if (isLoading || !studyPlanId) {
      setSessionHistory([]);
      return undefined;
    }

    let active = true;
    setSessionHistory([]);
    setIsHistoryLoading(true);
    setSessionHistoryError("");
    const query = new URLSearchParams({
      date: selectedDateKey,
      scheduleId: String(studyPlanId),
    });

    const fetchSessionHistory = async () => {
      try {
        const response = await fetch(
          `http://localhost:5000/api/sessions?${query.toString()}`,
          { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
        );
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Could not load session history");
        if (active) setSessionHistory(data.sessions || []);
      } catch (error) {
        if (active) setSessionHistoryError(error.message);
      } finally {
        if (active) setIsHistoryLoading(false);
      }
    };

    fetchSessionHistory();
    return () => {
      active = false;
    };
  }, [
    isLoading,
    studyPlanId,
    selectedDateKey,
    activeSession?.id,
    activeSession?.status,
  ]);

  useEffect(() => {
    if (isLoading || !studyPlanId) return undefined;
    const controller = new AbortController();
    setHistoryLoading(true);
    setHistoryError("");
    setAnalyticsLoading(true);
    setAnalyticsError("");
    const token = localStorage.getItem("token");
    const query = new URLSearchParams({
      from: historyRange.from,
      to: historyRange.to,
      scheduleId: String(studyPlanId),
    });

    Promise.all([
      fetch(`http://localhost:5000/api/sessions/history?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      }),
      fetch(`http://localhost:5000/api/sessions/analytics?${query.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      }),
    ]).then(async ([historyResponse, analyticsResponse]) => {
      const [historyData, analyticsData] = await Promise.all([
        historyResponse.json(),
        analyticsResponse.json(),
      ]);
      if (!historyResponse.ok) throw new Error(historyData.error || "Could not load study history");
      if (!analyticsResponse.ok) throw new Error(analyticsData.error || "Could not load analytics");
      setHistorySessions(historyData.sessions || []);
      setAnalytics(analyticsData);
    }).catch((error) => {
      if (error.name !== "AbortError") {
        setHistoryError(error.message);
        setAnalyticsError(error.message);
      }
    }).finally(() => {
      if (!controller.signal.aborted) {
        setHistoryLoading(false);
        setAnalyticsLoading(false);
      }
    });
    return () => controller.abort();
  }, [isLoading, studyPlanId, historyRange.from, historyRange.to, analyticsRefreshKey]);

  const handleSessionAction = useCallback(async (action, task) => {
    if (isSessionBusy) return;
    setIsSessionBusy(true);
    setSessionError("");
    try {
      const sessionId = activeSession?.id;
      const path = action === "start"
        ? "/api/sessions/start"
        : `/api/sessions/${sessionId}/${action}`;
      const response = await fetch(`http://localhost:5000${path}`, {
        method: action === "start" ? "POST" : action === "finish" ? "POST" : "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify(action === "start"
          ? {
              scheduleId: studyPlanId,
              taskId: task.taskId,
              scheduledDate: task.scheduledDate || selectedDateKey,
            }
          : {}),
      });
      const data = await response.json();
      if (!response.ok) {
        if (data.session) {
          setActiveSession({ ...data.session, receivedAt: Date.now() });
        }
        throw new Error(data.error || "Study session request failed");
      }
      setActiveSession(data.session ? { ...data.session, receivedAt: Date.now() } : null);
    } catch (error) {
      setSessionError(error.message);
    } finally {
      setIsSessionBusy(false);
    }
  }, [activeSession, isSessionBusy, selectedDateKey, studyPlanId]);

  useEffect(() => {
    if (isLoading || hasError || !studyPlanId) return undefined;
    let active = true;
    setHasRestoredProgress(false);
    setTodayTasks(selectedTasks.map((task) => ({ ...task, completed: false })));

    const restoreProgress = async () => {
      try {
        const response = await fetch(
          `http://localhost:5000/progress?date=${selectedDateKey}&studyPlanId=${studyPlanId}`,
          { headers: { Authorization: `Bearer ${localStorage.getItem("token")}` } }
        );
        if (!response.ok) throw new Error("Progress fetch failed");
        const progressData = await response.json();
        if (!active) return;
        const savedIndices = progressData.completedTaskIndices || [];
        const savedTaskIds = progressData.completedTaskIds || [];
        setTodayTasks(selectedTasks.map((task, index) => ({
          ...task,
          completed: savedTaskIds.includes(String(task.taskId)) || savedIndices.includes(index),
        })));
        setCompletionMap((previous) => ({
          ...previous,
          [selectedDateKey]: progressData.percentageCompleted || 0,
        }));
        setHasRestoredProgress(true);
      } catch (error) {
        if (!active) return;
        console.error("❌ Progress fetch error:", error);
        setHasError(true);
      }
    };

    restoreProgress();
    return () => {
      active = false;
    };
  }, [isLoading, hasError, studyPlanId, selectedDateKey, selectedTasks]);

  const toggleTask = useCallback((index) => {
    setTodayTasks((prevTasks) =>
      prevTasks.map((task, i) =>
        i === index ? { ...task, completed: !task.completed } : task
      )
    );
  }, []);

  const { totalDayHours, completedDayHours, percentComplete } = useMemo(() => {
    const total = todayTasks.reduce((sum, t) => sum + t.hours, 0);
    const completed = todayTasks
      .filter((t) => t.completed)
      .reduce((sum, t) => sum + t.hours, 0);
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
    return {
      totalDayHours: total,
      completedDayHours: completed,
      percentComplete: percent,
    };
  }, [todayTasks]);

  const saveProgress = useCallback(async () => {
    if (isLoading || !hasRestoredProgress || !studyPlanId || !todayTasks.length) return;

    const completedTaskIndices = todayTasks
      .map((task, i) => (task.completed ? i : -1))
      .filter((i) => i !== -1);
    const completedTaskIds = todayTasks
      .filter((task) => task.completed && task.taskId)
      .map((task) => String(task.taskId));

    const success = await saveProgressToBackend(
      selectedDateKey,
      percentComplete,
      completedTaskIndices,
      completedTaskIds,
      studyPlanId
    );

    if (success) {
      setCompletionMap((prev) => ({
        ...prev,
        [selectedDateKey]: percentComplete,
      }));
      setAnalyticsRefreshKey((value) => value + 1);
    }
  }, [
    selectedDateKey,
    percentComplete,
    todayTasks,
    isLoading,
    hasRestoredProgress,
    studyPlanId,
  ]);

  useEffect(() => {
    if (isLoading || !hasRestoredProgress) return;
    const timer = setTimeout(() => {
      saveProgress();
    }, 800);
    return () => clearTimeout(timer);
  }, [saveProgress, isLoading, hasRestoredProgress]);

  useEffect(() => {
    const handleBeforeUnload = () => {
      if (!isLoading && hasRestoredProgress) saveProgress();
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [saveProgress, isLoading, hasRestoredProgress]);

  const openReschedule = useCallback((task) => {
    setRescheduleTask(task);
    setRescheduleDate(task.scheduledDate);
    setRescheduleError("");
  }, []);

  const confirmReschedule = useCallback(async () => {
    if (!rescheduleTask?.taskId || !rescheduleDate) return;
    setIsRescheduling(true);
    setRescheduleError("");
    try {
      const response = await fetch(
        `http://localhost:5000/api/tasks/${rescheduleTask.taskId}/reschedule`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: JSON.stringify({ newDate: rescheduleDate }),
        }
      );
      const data = await response.json();
      if (!response.ok) {
        setRescheduleError(data.error || "Could not reschedule task");
        return;
      }
      const newTaskDate = rescheduleDate;
      setRescheduleTask(null);
      setRescheduleDate("");
      setAnalyticsRefreshKey((value) => value + 1);
      selectDate(parseLocalDate(newTaskDate));
      await fetchAllData();
    } catch (error) {
      setRescheduleError(error.message);
    } finally {
      setIsRescheduling(false);
    }
  }, [fetchAllData, rescheduleDate, rescheduleTask, selectDate]);

  const analyticsChartData = useMemo(() => {
    const daily = analytics?.daily || [];
    if (analyticsView === "daily") {
      return daily.map((item) => ({
        label: format(parseLocalDate(item.date), "MMM d"),
        actualHours: Number((item.actualSeconds / 3600).toFixed(2)),
        plannedHours: Number((item.plannedSeconds / 3600).toFixed(2)),
        completedHours: Number((item.completedSeconds / 3600).toFixed(2)),
      }));
    }
    const grouped = new Map();
    for (const item of daily) {
      const date = parseLocalDate(item.date);
      const key = analyticsView === "weekly"
        ? format(startOfWeek(date, { weekStartsOn: 1 }), "yyyy-MM-dd")
        : format(startOfMonth(date), "yyyy-MM-dd");
      const current = grouped.get(key) || { actualSeconds: 0, plannedSeconds: 0, completedSeconds: 0 };
      current.actualSeconds += item.actualSeconds;
      current.plannedSeconds += item.plannedSeconds;
      current.completedSeconds = (current.completedSeconds || 0) + (item.completedSeconds || 0);
      grouped.set(key, current);
    }
    return Array.from(grouped.entries()).map(([key, item]) => ({
      label: analyticsView === "weekly"
        ? `Week of ${format(parseLocalDate(key), "MMM d")}`
        : format(parseLocalDate(key), "MMMM yyyy"),
      actualHours: Number((item.actualSeconds / 3600).toFixed(2)),
      plannedHours: Number((item.plannedSeconds / 3600).toFixed(2)),
      completedHours: Number(((item.completedSeconds || 0) / 3600).toFixed(2)),
    }));
  }, [analytics, analyticsView]);

  const start = startOfWeek(startOfMonth(calendarMonth));
  const end = endOfWeek(endOfMonth(calendarMonth));
  const days = eachDayOfInterval({ start, end });
  const scheduleTaskDates = useMemo(
    () => new Set(scheduleTasks.map((task) => task.scheduledDate)),
    [scheduleTasks]
  );

  const getCompletionColor = (percent) => {
    if (percent === 100) return "bg-green-400";
    if (percent >= 75) return "bg-blue-400";
    if (percent >= 50) return "bg-yellow-400";
    return "bg-red-400";
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Loading...
      </div>
    );
  }

  if (hasError) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h1 className="text-2xl font-bold mb-4">Error Loading Data</h1>
          <button
            onClick={fetchAllData}
            className="bg-blue-500 text-white px-4 py-2 rounded"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-pink-50 to-yellow-100 p-4">
      {/* Header */}
      <div className="flex justify-between items-center bg-white p-4 rounded-xl shadow mb-6">
        <div className="text-lg font-bold">
          {examName} in {daysLeft} days
        </div>
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">SmartStudy</h1>
          <button className="rounded bg-indigo-600 px-3 py-2 text-sm text-white" onClick={() => navigate("/schedules")}>
            My schedules
          </button>
          <button className="rounded bg-emerald-600 px-3 py-2 text-sm text-white" onClick={() => navigate("/documents")}>
            Notes
          </button>
        </div>
        <div className="flex items-center space-x-4">
          {/* <FaBell className="text-xl text-gray-600" />
          <FaCog className="text-xl text-gray-600" /> */}
          <div className="relative" ref={profileMenuRef}>
            <button onClick={() => setShowProfileMenu((prev) => !prev)}>
              <FaUserCircle className="text-3xl text-gray-700 cursor-pointer" />
            </button>

            {showProfileMenu && (
              <div className="absolute right-0 mt-2 w-40 bg-white shadow-lg rounded-lg py-2 z-50 cursor-pointer ">
                <h2 className="w-full text-left px-4 py-2 hover:bg-gray-100 text-sm font-bold">
                  {userName}
                </h2>
                <button
                  className="w-full text-left px-4 py-2 hover:bg-gray-100 text-sm cursor-pointer font-bold"
                  onClick={handleLogout}
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-3 space-y-6">
          {/* Selected Date's Tasks */}
          <div className="bg-white p-6 rounded-xl shadow">
            <h2 className="text-lg font-semibold mb-2">Hi, {userName}</h2>
            {sessionError && (
              <p role="alert" className="mb-3 rounded bg-red-100 p-3 text-sm text-red-800">
                {sessionError}
              </p>
            )}
            <div className="mb-4 flex items-center justify-between gap-2">
              <button
                type="button"
                aria-label="Previous day"
                className="rounded px-3 py-1 hover:bg-gray-100"
                onClick={() => {
                  const previousDate = subDays(selectedDate, 1);
                  selectDate(previousDate);
                }}
              >
                ‹ Previous day
              </button>
              <h3 className="text-center text-gray-600">
                Tasks for {format(selectedDate, "EEEE, MMMM d, yyyy")}
              </h3>
              <button
                type="button"
                aria-label="Next day"
                className="rounded px-3 py-1 hover:bg-gray-100"
                onClick={() => {
                  const nextDate = addDays(selectedDate, 1);
                  selectDate(nextDate);
                }}
              >
                Next day ›
              </button>
            </div>
            {activeSession && activeSession.status !== "finished" &&
              !todayTasks.some((task) =>
                String(task.taskId) === String(activeSession.taskId) &&
                String(studyPlanId) === String(activeSession.scheduleId) &&
                task.scheduledDate === activeSession.scheduledDate
              ) && (
                <div className="mb-4 rounded-lg border border-indigo-200 bg-indigo-50 p-4">
                  <p className="font-semibold">
                    Session for {activeSession.subject}
                    {activeSession.topic ? ` — ${activeSession.topic}` : ""}
                  </p>
                  <p className="mb-1 text-xs text-gray-600">
                    Scheduled {activeSession.scheduledDate}; this session belongs to its original schedule.
                  </p>
                  <StudySessionTimer
                    task={{
                      taskId: activeSession.taskId,
                      subject: activeSession.subject,
                      task: activeSession.topic,
                      hours: activeSession.plannedDurationSeconds / 3600,
                      scheduledDate: activeSession.scheduledDate,
                    }}
                    scheduleId={activeSession.scheduleId}
                    activeSession={activeSession}
                    onAction={handleSessionAction}
                    isBusy={isSessionBusy || isSessionLoading}
                  />
                </div>
              )}
            {todayTasks.length === 0 ? (
              <p className="rounded bg-gray-50 p-4 text-gray-600">
                No study tasks scheduled for this day.
              </p>
            ) : (
              <>
                <ul className="space-y-3">
                  {todayTasks.map((task, index) => (
                    <li
                      key={`${task.subject}-${task.task}-${index}`}
                      className="flex items-center justify-between p-3 bg-blue-100 rounded"
                    >
                      <div>
                        <p className="font-medium">{toCamelCase(task.subject)}</p>
                        {task.task && <p className="text-sm text-gray-700">{task.task}</p>}
                        <p className="text-sm text-gray-600">{task.hours} hrs</p>
                        <StudySessionTimer
                          task={task}
                          scheduleId={studyPlanId}
                          activeSession={activeSession}
                          onAction={handleSessionAction}
                          isBusy={isSessionBusy || isSessionLoading}
                        />
                      </div>
                      {task.taskId && !task.completed && (
                          <button
                            type="button"
                            className="ml-2 rounded border border-indigo-300 px-2 py-1 text-xs text-indigo-700 hover:bg-indigo-50"
                            onClick={() => openReschedule(task)}
                          >
                            Reschedule
                          </button>
                      )}
                      <input
                        type="checkbox"
                        checked={task.completed || false}
                        onChange={() => toggleTask(index)}
                        aria-label={`Mark ${task.subject}${task.task ? `: ${task.task}` : ""} complete`}
                        className="h-5 w-5"
                      />
                    </li>
                  ))}
                </ul>
                <div className="mt-4 text-sm">
                  Completed: {completedDayHours} / {totalDayHours} hrs
                </div>
                <div className="w-full h-3 bg-gray-300 rounded mt-1">
                  <div
                    className={`h-3 rounded ${getCompletionColor(percentComplete)}`}
                    style={{ width: `${percentComplete}%` }}
                  />
                </div>
              </>
            )}
            <section className="mt-6 border-t pt-4">
              <h3 className="font-semibold">
                Study session history — {format(selectedDate, "MMMM d, yyyy")}
              </h3>
              {isHistoryLoading && <p role="status" className="mt-2 text-sm text-gray-500">Loading session history...</p>}
              {sessionHistoryError && (
                <p role="alert" className="mt-2 text-sm text-red-700">{sessionHistoryError}</p>
              )}
              {!isHistoryLoading && !sessionHistoryError && sessionHistory.length === 0 && (
                <p className="mt-2 text-sm text-gray-600">No study sessions recorded for this day.</p>
              )}
              {sessionHistory.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {sessionHistory.map((session) => (
                    <li key={session.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-gray-50 p-3 text-sm">
                      <div>
                        <p className="font-medium">
                          {toCamelCase(session.subject)}
                          {session.topic ? ` — ${session.topic}` : ""}
                        </p>
                        <p className="text-gray-600">
                          {session.status} · {format(new Date(session.startedAt), "h:mm a")}
                        </p>
                      </div>
                      <span className="font-mono">
                        {formatSessionDuration(session.elapsedSeconds)} studied
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <div className="bg-white p-6 rounded-xl shadow space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h3 className="text-lg font-semibold">Study history and analytics</h3>
                <p className="text-sm text-gray-600">Actual time comes from persisted study sessions.</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="text-xs text-gray-600">From
                  <input
                    type="date"
                    className="ml-1 rounded border px-2 py-1"
                    value={historyRange.from}
                    onChange={(event) => setHistoryRange((current) => ({ ...current, from: event.target.value }))}
                  />
                </label>
                <label className="text-xs text-gray-600">To
                  <input
                    type="date"
                    className="ml-1 rounded border px-2 py-1"
                    value={historyRange.to}
                    onChange={(event) => setHistoryRange((current) => ({ ...current, to: event.target.value }))}
                  />
                </label>
                <select
                  className="rounded border px-2 py-1 text-sm"
                  value={analyticsView}
                  onChange={(event) => setAnalyticsView(event.target.value)}
                  aria-label="Analytics view"
                >
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </div>
            </div>

            {analyticsLoading && <p role="status" className="text-sm text-gray-500">Loading analytics...</p>}
            {analyticsError && <p role="alert" className="text-sm text-red-700">{analyticsError}</p>}
            {analytics && (
              <>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded bg-indigo-50 p-3">
                    <p className="text-xs text-gray-600">Total actual</p>
                    <p className="font-semibold">{(analytics.totalActualSeconds / 3600).toFixed(2)} hrs</p>
                  </div>
                  <div className="rounded bg-indigo-50 p-3">
                    <p className="text-xs text-gray-600">Finished sessions</p>
                    <p className="font-semibold">{analytics.completedSessions}</p>
                  </div>
                  <div className="rounded bg-indigo-50 p-3">
                    <p className="text-xs text-gray-600">Planned</p>
                    <p className="font-semibold">{(analytics.plannedSeconds / 3600).toFixed(2)} hrs</p>
                  </div>
                  <div className="rounded bg-indigo-50 p-3">
                    <p className="text-xs text-gray-600">Completed tasks</p>
                    <p className="font-semibold">{((analytics.totalCompletedSeconds || 0) / 3600).toFixed(2)} hrs</p>
                  </div>
                  <div className="rounded bg-indigo-50 p-3">
                    <p className="text-xs text-gray-600">Average per day</p>
                    <p className="font-semibold">
                      {analytics.daily?.length
                        ? (analytics.totalActualSeconds / 3600 / analytics.daily.length).toFixed(2)
                        : "0.00"} hrs
                    </p>
                  </div>
                </div>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analyticsChartData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="label" />
                      <YAxis unit="h" />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="plannedHours" name="Planned hours" fill="#93c5fd" />
                      <Bar dataKey="completedHours" name="Completed task hours" fill="#22c55e" />
                      <Bar dataKey="actualHours" name="Actual hours" fill="#6366f1" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            )}

            <div>
              <h4 className="mb-2 font-semibold">Selected date task status</h4>
              <div className="flex flex-wrap gap-2 text-sm">
                <span className="rounded bg-green-100 px-3 py-1">Completed: {todayTasks.filter((task) => task.completed).length}</span>
                <span className="rounded bg-blue-100 px-3 py-1">
                  Pending: {todayTasks.filter((task) => !task.completed && selectedDateKey >= todayKey).length}
                </span>
                <span className="rounded bg-red-100 px-3 py-1">
                  Missed: {todayTasks.filter((task) => !task.completed && selectedDateKey < todayKey).length}
                </span>
              </div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold">Range history</h4>
              {historyLoading && <p role="status" className="text-sm text-gray-500">Loading history...</p>}
              {historyError && <p role="alert" className="text-sm text-red-700">{historyError}</p>}
              {!historyLoading && !historyError && historySessions.length === 0 && (
                <p className="text-sm text-gray-600">No study sessions in this date range.</p>
              )}
              {historySessions.length > 0 && (
                <div className="max-h-72 overflow-y-auto space-y-2">
                  {historySessions.map((session) => (
                    <div key={session.id} className="grid grid-cols-2 gap-2 rounded bg-gray-50 p-3 text-sm sm:grid-cols-5">
                      <span>{session.scheduledDate}</span>
                      <span className="font-medium">{toCamelCase(session.subject)}{session.topic ? ` — ${session.topic}` : ""}</span>
                      <span>{(session.plannedDurationSeconds / 3600).toFixed(2)} planned hrs</span>
                      <span>{(session.elapsedSeconds / 3600).toFixed(2)} actual hrs</span>
                      <span className="capitalize">{session.status}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Subject Progress */}
          <div className="bg-white p-4 rounded-xl shadow">
            <h3 className="font-semibold mb-2">Need Help?</h3>
            <button
              className="bg-purple-500 text-white px-4 py-2 rounded"
              onClick={() => setShowChat(true)}
            >
              Ask AI
            </button>
          </div>

          {/* Quick Task Add */}
          {/* <div className="bg-white p-6 rounded-xl shadow">
            <h3 className="mb-4 font-semibold">Add Quick Task</h3>
            <button className="bg-blue-500 text-white px-4 py-2 rounded">
              + Add Task
            </button>
          </div> */}
        </div>

        {/* Right Column */}
        <div className="lg:col-span-1 space-y-6">
          {/* Calendar */}
          <div className="bg-white p-4 rounded-xl shadow">
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                aria-label="Previous month"
                className="rounded px-2 py-1 hover:bg-gray-100"
                onClick={() => setCalendarMonth((month) => subMonths(month, 1))}
              >
                ‹
              </button>
              <h3 className="font-semibold">{format(calendarMonth, "MMMM yyyy")}</h3>
              <button
                type="button"
                aria-label="Next month"
                className="rounded px-2 py-1 hover:bg-gray-100"
                onClick={() => setCalendarMonth((month) => addMonths(month, 1))}
              >
                ›
              </button>
            </div>
            <p className="mb-3 text-xs text-gray-600">
              Schedule: {format(startDate, "MMM d, yyyy")} – {format(examDate, "MMM d, yyyy")}
            </p>
            <div className="grid grid-cols-7 gap-1 text-xs text-center">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="font-bold text-gray-500">
                  {d}
                </div>
              ))}
              {days.map((day) => {
                const dateKey = format(day, "yyyy-MM-dd");
                const completion = completionMap[dateKey] ?? 0;
                const isToday = isSameDay(day, today);
                const isOutsideSchedule =
                  isBefore(startOfDay(day), startOfDay(startDate)) ||
                  isAfter(startOfDay(day), startOfDay(examDate));
                const isSelected = isSameDay(day, selectedDate);
                const hasTasks = scheduleTaskDates.has(dateKey) ||
                  (scheduleTasks.length === 0 &&
                    legacyManualTasks.length > 0 &&
                    !isOutsideSchedule);

                return (
                  <button
                    key={dateKey}
                    type="button"
                    aria-label={`${format(day, "MMMM d, yyyy")}${hasTasks ? ", tasks scheduled" : ""}`}
                    aria-pressed={isSelected}
                    onClick={() => {
                      selectDate(day);
                    }}
                    className={`relative rounded p-1 ${
                      isSelected
                        ? "bg-indigo-600 text-white"
                        : isOutsideSchedule
                          ? "text-gray-400 hover:bg-gray-100"
                          : getCompletionColor(completion)
                    } ${isToday && !isSelected ? "ring-2 ring-blue-700" : ""}`}
                  >
                    {format(day, "d")}
                    {hasTasks && (
                      <span
                        aria-hidden="true"
                        className={`absolute bottom-0.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${
                          isSelected ? "bg-white" : "bg-indigo-700"
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Motivation */}
          <div className="bg-white p-4 rounded-xl shadow">
            <h3 className="font-semibold mb-2">Motivation</h3>
            <p className="text-sm italic text-gray-700">"{quote}"</p>
          </div>
        </div>
      </div>
      {rescheduleTask && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-5 shadow-xl">
            <h3 className="mb-2 text-lg font-semibold">Reschedule task</h3>
            <p className="mb-4 text-sm text-gray-700">
              {rescheduleTask.subject}{rescheduleTask.task ? ` — ${rescheduleTask.task}` : ""}
            </p>
            <label className="mb-3 block text-sm">
              Proposed date
              <input
                type="date"
                className="mt-1 w-full rounded border px-3 py-2"
                min={format(startDate, "yyyy-MM-dd")}
                max={format(examDate, "yyyy-MM-dd")}
                value={rescheduleDate}
                onChange={(event) => setRescheduleDate(event.target.value)}
              />
            </label>
            <div className="mb-4 flex flex-wrap gap-2">
              <button
                type="button"
                className="rounded border px-3 py-1 text-sm"
                onClick={() => setRescheduleDate(format(addDays(parseLocalDate(rescheduleTask.scheduledDate), 1), "yyyy-MM-dd"))}
              >
                Next day
              </button>
              <button
                type="button"
                className="rounded border px-3 py-1 text-sm"
                onClick={() => {
                  let weekend = addDays(parseLocalDate(rescheduleTask.scheduledDate), 1);
                  while (weekend.getDay() !== 0 && weekend.getDay() !== 6) weekend = addDays(weekend, 1);
                  setRescheduleDate(format(weekend, "yyyy-MM-dd"));
                }}
              >
                Next weekend
              </button>
            </div>
            {rescheduleError && <p role="alert" className="mb-3 rounded bg-red-100 p-2 text-sm text-red-800">{rescheduleError}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="rounded border px-3 py-2 text-sm"
                disabled={isRescheduling}
                onClick={() => setRescheduleTask(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="rounded bg-indigo-600 px-3 py-2 text-sm text-white disabled:opacity-60"
                disabled={isRescheduling || !rescheduleDate}
                onClick={confirmReschedule}
              >
                {isRescheduling ? "Saving..." : "Confirm reschedule"}
              </button>
            </div>
          </div>
        </div>
      )}
      {showChat && (
        <div className="fixed top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-[500px] bg-white shadow-xl rounded-xl p-4 border z-50">
          <div className="flex justify-between items-center mb-2">
            <h3 className="font-bold text-purple-600">Ask AI</h3>
            <button
              onClick={() => {
                setShowChat(false);
                setAiQuestion("");
                setAiAnswer("");
              }}
              className="text-red-500 font-bold text-lg"
            >
              ❌
            </button>
          </div>

          <textarea
            className="w-full border rounded p-2 text-sm resize-none h-32"
            placeholder="Type your question..."
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
          />

          <button
            onClick={handleAskAI}
            disabled={isAsking}
            className="bg-purple-500 text-white mt-2 px-3 py-1 rounded text-sm"
          >
            {isAsking ? "Thinking..." : "Ask"}
          </button>

          {aiAnswer && (
            <div className="mt-3 p-2 bg-gray-100 text-sm rounded h-40 overflow-y-auto whitespace-pre-wrap">
              {aiAnswer}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Dashboard; 