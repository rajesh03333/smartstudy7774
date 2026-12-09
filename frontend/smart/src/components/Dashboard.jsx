import React, {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { FaUserCircle, FaBell, FaCog } from "react-icons/fa";
import { useNavigate, useParams } from "react-router-dom";
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameDay,
} from "date-fns";
import { isBefore, isAfter, startOfDay } from "date-fns";

const parseLocalDate = (value) => {
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  return new Date(year, month - 1, day);
};

const saveProgressToBackend = async (
  dateKey,
  percentComplete,
  completedTaskIndices,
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
  const [todayTasks, setTodayTasks] = useState([]);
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
  const daysLeft = Math.ceil((examDate - today) / (1000 * 60 * 60 * 24));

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
    setIsLoading(true);
    setHasError(false);
    const token = localStorage.getItem("token");

    try {
      let dashboardData;
      if (scheduleId) {
        const scheduleRes = await fetch(`http://localhost:5000/api/schedules/${scheduleId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const scheduleResponse = await scheduleRes.json();
        if (!scheduleRes.ok) throw new Error(scheduleResponse.error || "Schedule fetch failed");
        const schedule = scheduleResponse.schedule;
        const dateKey = (value) => String(value).slice(0, 10);
        const savedTasks = (schedule.tasks || [])
          .filter((task) => dateKey(task.scheduledDate) === todayKey)
          .map((task) => ({
            task: task.topic || "",
            subject: task.subject,
            hours: task.duration,
          }));
        const legacyTasks = schedule.aiPlan?.[todayKey] ||
          schedule.manual?.subjectPlans?.map((subject) => ({
            task: "",
            subject: subject.subject,
            hours: subject.hours,
          })) || [];
        dashboardData = {
          name: schedule.user?.name || "",
          examName: schedule.name || schedule.examName,
          examDate: schedule.endDate || schedule.examDate,
          startDate: schedule.startDate,
          subjects: schedule.subjects || [],
          todayTasks: savedTasks.length ? savedTasks : legacyTasks,
          completionMap: {},
          studyPlanId: schedule._id,
        };
      } else {
        const dashboardRes = await fetch("http://localhost:5000/dashboard/data", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!dashboardRes.ok) throw new Error("Dashboard fetch failed");
        dashboardData = await dashboardRes.json();
      }
      setUserName(dashboardData.name);
      setExamName(dashboardData.examName);
      setExamDate(scheduleId ? parseLocalDate(dashboardData.examDate) : new Date(dashboardData.examDate));
      setStartDate(scheduleId ? parseLocalDate(dashboardData.startDate) : new Date(dashboardData.startDate));
      setCompletionMap(dashboardData.completionMap || {});
      setStudyPlanId(dashboardData.studyPlanId);

      const progressRes = await fetch(
        `http://localhost:5000/progress?date=${todayKey}&studyPlanId=${dashboardData.studyPlanId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!progressRes.ok) throw new Error("Progress fetch failed");

      const progressData = await progressRes.json();
      const savedIndices = progressData.completedTaskIndices || [];

      const enrichedTasks = dashboardData.todayTasks.map((task, index) => ({
        ...task,
        completed: savedIndices.includes(index),
      }));

      setTodayTasks(enrichedTasks);
      setHasRestoredProgress(true);
    } catch (err) {
      console.error("❌ Fetch error:", err);
      setHasError(true);
    } finally {
      setIsLoading(false);
    }
  }, [scheduleId, todayKey]);

  useEffect(() => {
    fetchAllData();
    setQuote(quotes[Math.floor(Math.random() * quotes.length)]);
  }, [fetchAllData, quotes]);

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
    if (isLoading || !hasRestoredProgress || !studyPlanId) return;

    const completedTaskIndices = todayTasks
      .map((task, i) => (task.completed ? i : -1))
      .filter((i) => i !== -1);

    const success = await saveProgressToBackend(
      todayKey,
      percentComplete,
      completedTaskIndices,
      studyPlanId
    );

    if (success) {
      setCompletionMap((prev) => ({
        ...prev,
        [todayKey]: percentComplete,
      }));
    }
  }, [
    todayKey,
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

  const start = startOfWeek(startOfMonth(today));
  const end = endOfWeek(endOfMonth(today));
  const days = eachDayOfInterval({ start, end });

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
          {/* Today's Tasks */}
          <div className="bg-white p-6 rounded-xl shadow">
            <h2 className="text-lg font-semibold mb-2">Hi, {userName}</h2>
            <h3 className="mb-4 text-gray-600">Today's Tasks</h3>
            <ul className="space-y-3">
              {todayTasks.map((task, index) => (
                <li
                  key={index}
                  className="flex items-center justify-between p-3 bg-blue-100 rounded"
                >
                  <div>
                    <p className="font-medium">
                      {task.task} {toCamelCase(task.subject)}
                    </p>
                    <p className="text-sm text-gray-600">{task.hours} hrs</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={task.completed || false}
                    onChange={() => toggleTask(index)}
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
            <h3 className="font-semibold mb-2">
              Calendar – {format(today, "MMMM yyyy")}
            </h3>
            <div className="grid grid-cols-7 gap-1 text-xs text-center">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <div key={d} className="font-bold text-gray-500">
                  {d}
                </div>
              ))}
              {days.map((day, i) => {
                const dateKey = format(day, "yyyy-MM-dd");
                const completion = completionMap[dateKey] ?? 0;
                const isToday = isSameDay(day, today);
                const isBeforeStart =
                  !isSameDay(day, today) &&
                  (isBefore(startOfDay(day), startOfDay(startDate)) ||
                    isAfter(startOfDay(day), startOfDay(examDate)));

                const bgColor = isBeforeStart
                  ? "bg-white text-gray-400"
                  : getCompletionColor(completion);
                const border = isToday ? "ring-2 ring-blue-700" : "";

                return (
                  <div key={i} className={`p-1 rounded ${bgColor} ${border}`}>
                    {format(day, "d")}
                  </div>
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