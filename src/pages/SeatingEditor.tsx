import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Stage, Layer, Group, Rect, Text } from "react-konva";
import { Plus, Trash2, Armchair, Users, LayoutGrid } from "lucide-react";
import { logout } from "../services/auth";
import { encryptData, decryptData } from "../services/secureStorage";
import "./SeatingEditor.css";

type StudentRecord = Record<string, string>;

type ReadingPeriod =
  | "Autumn 1"
  | "Autumn 2"
  | "Spring 1"
  | "Spring 2"
  | "Summer 1"
  | "Summer 2";

const READING_PERIODS: ReadingPeriod[] = [
  "Autumn 1",
  "Autumn 2",
  "Spring 1",
  "Spring 2",
  "Summer 1",
  "Summer 2",
];

interface Desk {
  id: number;
  x: number;
  y: number;
  studentIndex: number | null;
}

interface LocationState {
  students?: StudentRecord[];
}

interface ClassroomLabel {
  id: number;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  bold: boolean;
}
interface SavedPlan {
  students: StudentRecord[];
  desks: Desk[];
  nextDeskId: number;
  frontPosition: {
    x: number;
    y: number;
  };
  doorPosition: {
    x: number;
    y: number;
  };
  className: string;
  classNamePosition: {
    x: number;
    y: number;
  };
  classNameFontSize: number;
  classNameColor: string;
  classNameBold: boolean;
  classNameAlign: "left" | "center" | "right";
  labels: ClassroomLabel[];
  nextLabelId: number;
  readingPeriod: ReadingPeriod;
  firstFive: (number | null)[];
  manualStrategies: string;
}

const STAGE_WIDTH = 1780;
const STAGE_HEIGHT = 1400;
const DESK_WIDTH = 150;
const DESK_HEIGHT = 100;

// Normalise column headings so Bromcom headings can be matched reliably.
function normalise(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function getField(student: StudentRecord, heading: string): string {
  const key = Object.keys(student).find(
    (item) => normalise(item) === normalise(heading),
  );

  return key ? String(student[key] ?? "").trim() : "";
}

function getReadingSasAge(
  student: StudentRecord,
  period: ReadingPeriod,
): string {
  const classCode = getField(student, "Class");
  const year = classCode.match(/^\s*(\d{1,2})/)?.[1];

  if (!year) return "";

  return getField(student, `SAS - ${period} - ${year} - Reading`);
}

function getStudentName(student: StudentRecord, index: number): string {
  return (
    getField(student, "Students") ||
    getField(student, "Student Name") ||
    getField(student, "Full Name") ||
    `Student ${String(index + 1).padStart(2, "0")}`
  );
}

function getStudentId(student: StudentRecord): string {
  return getField(student, "AdmissionNo") || getField(student, "UPN") || "";
}

function isYes(value: string): boolean {
  return ["y", "yes", "true", "1"].includes(value.trim().toLowerCase());
}

function hasSEN(student: StudentRecord): boolean {
  const status = getField(student, "SEN Status Name");
  const need = getField(student, "SEN Need Name");

  const noSENValues = ["", "n", "no", "none", "n/a"];

  return (
    !noSENValues.includes(status.trim().toLowerCase()) ||
    !noSENValues.includes(need.trim().toLowerCase())
  );
}

function createInitialDesks(): Desk[] {
  return Array.from({ length: 40 }, (_, index) => ({
    id: index + 1,
    x: 40 + (index % 5) * 180,
    y: 110 + Math.floor(index / 5) * 125,
    studentIndex: null,
  }));
}

function SeatingEditor() {
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };
  const stageRef = useRef(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [printMode, setPrintMode] = useState<"quick" | "detailed" | null>(null);

  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordAction, setPasswordAction] = useState<"save" | "load" | null>(
    null,
  );

  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [students, setStudents] = useState<StudentRecord[]>(
    () => (location.state as LocationState | null)?.students ?? [],
  );

  const [readingPeriod, setReadingPeriod] = useState<ReadingPeriod>("Autumn 2");

  const [desks, setDesks] = useState<Desk[]>(createInitialDesks);
  const [selectedDeskId, setSelectedDeskId] = useState<number | null>(null);
  const [nextDeskId, setNextDeskId] = useState(41);
  const [frontPosition, setFrontPosition] = useState({ x: 650, y: 25 });
  const [doorPosition, setDoorPosition] = useState({
    x: 1650,
    y: 600,
  });

  const [className, setClassName] = useState("CLASS NAME");

  const [classNamePosition, setClassNamePosition] = useState({
    x: 650,
    y: 80,
  });

  const [classNameFontSize, setClassNameFontSize] = useState(30);
  const [classNameColor, setClassNameColor] = useState("#1e293b");
  const [classNameBold, setClassNameBold] = useState(true);
  const [classNameAlign, setClassNameAlign] = useState<
    "left" | "center" | "right"
  >("center");

  const [labels, setLabels] = useState<ClassroomLabel[]>([]);
  const [nextLabelId, setNextLabelId] = useState(1);
  const [selectedLabelId, setSelectedLabelId] = useState<number | null>(null);
  const [labelDraft, setLabelDraft] = useState("");

  const [firstFive, setFirstFive] = useState<(number | null)[]>([
    null,
    null,
    null,
    null,
    null,
  ]);
  const [manualStrategies, setManualStrategies] = useState("");
  const [showStrategyEditor, setShowStrategyEditor] = useState(false);

  const [studentSearch, setStudentSearch] = useState("");

  const [studentFilter, setStudentFilter] = useState<
    "all" | "seated" | "unseated"
  >("unseated");

  const selectedDesk = desks.find((desk) => desk.id === selectedDeskId);
  const selectedLabel = labels.find((label) => label.id === selectedLabelId);

  const addLabel = () => {
    const text = labelDraft.trim();

    if (!text) {
      alert("Please enter some text for the label.");
      return;
    }

    const newLabel: ClassroomLabel = {
      id: nextLabelId,
      text,
      x: 500,
      y: 250,
      fontSize: 22,
      color: "#334155",
      bold: true,
    };

    setLabels((previous) => [...previous, newLabel]);
    setNextLabelId((previous) => previous + 1);
    setSelectedLabelId(newLabel.id);
    setLabelDraft("");
  };

  const updateLabel = (id: number, changes: Partial<ClassroomLabel>) => {
    setLabels((previous) =>
      previous.map((label) =>
        label.id === id ? { ...label, ...changes } : label,
      ),
    );
  };

  const deleteSelectedLabel = () => {
    if (selectedLabelId === null) return;

    setLabels((previous) =>
      previous.filter((label) => label.id !== selectedLabelId),
    );

    setSelectedLabelId(null);
  };

  const savePlan = () => {
    setPassword("");
    setPasswordAction("save");
    setPasswordDialogOpen(true);
  };

  const exportPDF = (mode: "quick" | "detailed") => {
    setPrintMode(mode);
  };

  useEffect(() => {
    if (!printMode) return;

    const handleAfterPrint = () => {
      setPrintMode(null);
    };

    window.addEventListener("afterprint", handleAfterPrint);

    window.print();

    return () => {
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [printMode]);

  const loadPlan = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    setSelectedFile(file);
    setPassword("");
    setPasswordAction("load");
    setPasswordDialogOpen(true);

    event.target.value = "";
  };

  const processPassword = async () => {
    if (!password || !passwordAction) return;

    if (passwordAction === "save") {
      if (password.length < 8) {
        alert("Please use a password with at least 8 characters.");
        return;
      }

      const plan: SavedPlan = {
        students,
        desks,
        nextDeskId,
        frontPosition,
        doorPosition,
        className,
        classNamePosition,
        classNameFontSize,
        classNameColor,
        classNameBold,
        classNameAlign,
        labels,
        nextLabelId,
        readingPeriod,
        firstFive,
        manualStrategies,
      };

      try {
        const encryptedText = await encryptData(plan, password);

        const blob = new Blob([encryptedText], {
          type: "application/json",
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "classroom-plan.seatplan";

        document.body.appendChild(link);
        link.click();
        link.remove();

        window.setTimeout(() => URL.revokeObjectURL(url), 1000);

        alert("Encrypted seating plan saved successfully.");
      } catch {
        alert("Unable to encrypt or save the seating plan.");
        return;
      }
    }

    if (passwordAction === "load") {
      if (!selectedFile) {
        alert("Please select a seating-plan file.");
        return;
      }

      try {
        const encryptedText = await selectedFile.text();

        const plan = await decryptData<SavedPlan>(encryptedText, password);

        if (
          !Array.isArray(plan.students) ||
          !Array.isArray(plan.desks) ||
          !Array.isArray(plan.labels) ||
          !Array.isArray(plan.firstFive)
        ) {
          throw new Error("Invalid seating-plan file.");
        }

        setStudents(plan.students);
        setDesks(plan.desks);
        setNextDeskId(plan.nextDeskId);
        setFrontPosition(plan.frontPosition);
        setDoorPosition(plan.doorPosition);
        setClassName(plan.className);
        setClassNamePosition(plan.classNamePosition);
        setClassNameFontSize(plan.classNameFontSize);
        setClassNameColor(plan.classNameColor);
        setClassNameBold(plan.classNameBold);
        setClassNameAlign(plan.classNameAlign);
        setLabels(plan.labels);
        setNextLabelId(plan.nextLabelId);
        setReadingPeriod(plan.readingPeriod);
        setFirstFive(plan.firstFive);
        setManualStrategies(plan.manualStrategies);

        setSelectedDeskId(null);
        setSelectedLabelId(null);
        setLabelDraft("");

        alert("Seating plan loaded successfully.");
      } catch {
        alert("Unable to load the seating plan. Check your password or file.");
        return;
      }
    }

    setPasswordDialogOpen(false);
    setPassword("");
    setPasswordAction(null);
    setSelectedFile(null);
  };

  const closePasswordDialog = () => {
    setPasswordDialogOpen(false);
    setPassword("");
    setPasswordAction(null);
    setSelectedFile(null);
  };

  const resetPlan = () => {
    const confirmed = window.confirm(
      "Reset the classroom to 40 empty seats? This will remove the current seat assignments and arrangement.",
    );

    if (!confirmed) return;

    setDesks(createInitialDesks());
    setNextDeskId(41);
    setSelectedDeskId(null);
    setFrontPosition({ x: 650, y: 25 });
    setDoorPosition({ x: 1650, y: 600 });
    setClassName("CLASS NAME");
    setClassNamePosition({ x: 650, y: 80 });
    setClassNameFontSize(30);
    setClassNameColor("#1e293b");
    setClassNameBold(true);
    setClassNameAlign("center");
    setLabels([]);
    setNextLabelId(1);
    setSelectedLabelId(null);
    setLabelDraft("");
    setFirstFive([null, null, null, null, null]);
    setManualStrategies("");
  };

  const selectedStudent =
    selectedDesk?.studentIndex !== null &&
    selectedDesk?.studentIndex !== undefined
      ? students[selectedDesk.studentIndex]
      : undefined;

  const assignedStudentIndexes = desks
    .map((desk) => desk.studentIndex)
    .filter((index): index is number => index !== null);

  const seatedCount = assignedStudentIndexes.length;

  const filteredStudents = students
    .map((student, index) => ({
      student,
      index,
      name: getStudentName(student, index),
      admissionNo: getStudentId(student),
      isSeated: assignedStudentIndexes.includes(index),
    }))
    .filter((item) => {
      const search = studentSearch.trim().toLowerCase();

      const matchesSearch =
        item.name.toLowerCase().includes(search) ||
        item.admissionNo.toLowerCase().includes(search);

      const matchesFilter =
        studentFilter === "all" ||
        (studentFilter === "seated" && item.isSeated) ||
        (studentFilter === "unseated" && !item.isSeated);

      return matchesSearch && matchesFilter;
    });

  // Add another seat.
  const addDesk = () => {
    const index = desks.length;

    const newDesk: Desk = {
      id: nextDeskId,
      x: 40 + (index % 5) * 330,
      y: 110 + Math.floor(index / 5) * 150,
      studentIndex: null,
    };

    setDesks((previous) => [...previous, newDesk]);
    setSelectedDeskId(nextDeskId);
    setNextDeskId((previous) => previous + 1);
  };

  // Arrange the existing seats.

  const arrangeDesks = (layout: "rows" | "pairs" | "u-shape") => {
    setDesks((previousDesks) =>
      previousDesks.map((desk, index) => {
        let x = 40;
        let y = 110;

        if (layout === "rows") {
          const column = index % 5;
          const row = Math.floor(index / 5);

          x = 40 + column * 180;
          y = 110 + row * 150;
        }

        if (layout === "pairs") {
          const pair = Math.floor(index / 2);
          const position = index % 2;

          x = 60 + (pair % 3) * 540;
          y = 110 + Math.floor(pair / 3) * 180 + position * 110;
        }
        if (layout === "u-shape") {
          const leftSeats = 8;
          const rightSeats = 10;
          const bottomSeats = 10;

          const leftX = 40;
          const rightX = 1580;

          const topY = 110;
          const sideGap = 120;

          const bottomY = topY + (rightSeats - 1) * sideGap;

          if (index < leftSeats) {
            // Left side
            x = leftX;
            y = topY + index * sideGap;
          } else if (index < leftSeats + rightSeats) {
            // Right side
            x = rightX;
            y = topY + (index - leftSeats) * sideGap;
          } else if (index < leftSeats + rightSeats + bottomSeats) {
            // Bottom row
            const bottomIndex = index - leftSeats - rightSeats;

            x = 230 + bottomIndex * 130;
            y = bottomY;
          } else {
            // Extra seats parked in the middle for later use
            const extraIndex = index - leftSeats - rightSeats - bottomSeats;

            const col = extraIndex % 4;
            const row = Math.floor(extraIndex / 4);

            x = 500 + col * 180;
            y = 400 + row * 130;
          }
        }
        return { ...desk, x, y };
      }),
    );
  };

  // Move a seat while keeping its student assigned.
  const moveDesk = (id: number, x: number, y: number) => {
    setDesks((previous) =>
      previous.map((desk) =>
        desk.id === id
          ? {
              ...desk,
              x: Math.max(10, Math.min(x, STAGE_WIDTH - DESK_WIDTH - 10)),
              y: Math.max(70, Math.min(y, STAGE_HEIGHT - DESK_HEIGHT - 10)),
            }
          : desk,
      ),
    );
  };

  // Assign a student to the selected seat.
  const assignStudent = (value: string) => {
    if (selectedDeskId === null) return;

    const studentIndex = value === "" ? null : Number(value);

    setDesks((previous) =>
      previous.map((desk) => {
        if (desk.id === selectedDeskId) {
          return { ...desk, studentIndex };
        }

        if (studentIndex !== null && desk.studentIndex === studentIndex) {
          return { ...desk, studentIndex: null };
        }

        return desk;
      }),
    );
  };

  // Move a student to another seat.
  // If the destination is occupied, swap the two students.
  const moveStudentToSeat = (studentIndex: number, targetDeskId: number) => {
    setDesks((previousDesks) => {
      const sourceDesk = previousDesks.find(
        (desk) => desk.studentIndex === studentIndex,
      );

      const targetDesk = previousDesks.find((desk) => desk.id === targetDeskId);

      if (!sourceDesk || !targetDesk || sourceDesk.id === targetDeskId) {
        return previousDesks;
      }

      const targetStudentIndex = targetDesk.studentIndex;

      return previousDesks.map((desk) => {
        if (desk.id === sourceDesk.id) {
          return { ...desk, studentIndex: targetStudentIndex };
        }

        if (desk.id === targetDeskId) {
          return { ...desk, studentIndex };
        }

        return desk;
      });
    });

    setSelectedDeskId(targetDeskId);
  };

  const removeDesk = () => {
    if (selectedDeskId === null) return;

    setDesks((previous) =>
      previous.filter((desk) => desk.id !== selectedDeskId),
    );

    setSelectedDeskId(null);
  };

  // Select up to five different students.
  const updateFirstFive = (position: number, value: string) => {
    const studentIndex = value === "" ? null : Number(value);

    setFirstFive((previous) =>
      previous.map((item, index) => (index === position ? studentIndex : item)),
    );
  };

  const usedFirstFive = firstFive.filter(
    (item): item is number => item !== null,
  );

  // Gather SEN information and strategies from Bromcom.
  const senStudents = students
    .map((student, index) => ({
      student,
      index,
      name: getStudentName(student, index),
      need: getField(student, "SEN Need Name"),
      status: getField(student, "SEN Status Name"),
      strategy1: getField(student, "UDF_SENST1"),
      strategy2: getField(student, "UDF_SENST2"),
    }))
    .filter(
      (item) =>
        item.need || item.strategy1 || item.strategy2 || hasSEN(item.student),
    );

  if (students.length === 0) {
    return (
      <div className="seating-empty">
        <Armchair size={45} />
        <h2>No student records found</h2>
        <p>
          Please import your Bromcom CSV file before creating a seating plan.
        </p>
        <Link to="/import-students" className="back-to-import">
          Import students
        </Link>
      </div>
    );
  }

  return (
    <div className={`seating-page ${printMode ? `print-${printMode}` : ""}`}>
      <header className="seating-header">
        <div>
          {passwordDialogOpen && (
            <div className="password-dialog-overlay">
              <div
                className="password-dialog"
                role="dialog"
                aria-modal="true"
                aria-labelledby="password-dialog-title"
              >
                <h2 id="password-dialog-title">
                  {passwordAction === "save"
                    ? "Encrypt seating plan"
                    : "Unlock seating plan"}
                </h2>

                <p>
                  {passwordAction === "save"
                    ? "Create a password with at least 8 characters."
                    : "Enter the password used to encrypt this seating plan."}
                </p>

                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    void processPassword();
                  }}
                >
                  <label htmlFor="plan-password">Password</label>

                  <input
                    id="plan-password"
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete={
                      passwordAction === "save"
                        ? "new-password"
                        : "current-password"
                    }
                    minLength={passwordAction === "save" ? 8 : undefined}
                    required
                    autoFocus
                  />

                  <div className="password-dialog-actions">
                    <button type="button" onClick={closePasswordDialog}>
                      Cancel
                    </button>

                    <button type="submit">
                      {passwordAction === "save"
                        ? "Encrypt and Save"
                        : "Unlock and Load"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".seatplan,.json"
            style={{ display: "none" }}
            onChange={loadPlan}
          />

          <p className="page-eyebrow">CLASSROOM MANAGEMENT</p>
          <h1>Classroom seating plan - HAPU</h1>
          <p>Arrange seats and assign students to your classroom.</p>
        </div>

        <div className="seating-header-count">
          <Users size={19} />
          <span>{students.length} students imported</span>

          <button
            type="button"
            className="layout-button"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </header>

      <div className="seating-workspace">
        <main className="classroom-panel">
          <div className="classroom-toolbar">
            <div>
              <h2>Classroom layout</h2>
              <p>Drag seats to arrange your classroom.</p>
            </div>

            <div className="layout-controls">
              <input
                type="text"
                className="class-name-input"
                value={className === "CLASS NAME" ? "" : className}
                placeholder="Enter class name..."
                onChange={(event) => setClassName(event.target.value)}
              />

              <label className="class-format-control">
                Reading period
                <select
                  value={readingPeriod}
                  onChange={(event) =>
                    setReadingPeriod(event.target.value as ReadingPeriod)
                  }
                >
                  {READING_PERIODS.map((period) => (
                    <option key={period} value={period}>
                      {period}
                    </option>
                  ))}
                </select>
              </label>

              <label className="class-format-control">
                Size
                <select
                  value={classNameFontSize}
                  onChange={(event) =>
                    setClassNameFontSize(Number(event.target.value))
                  }
                >
                  <option value={20}>20</option>
                  <option value={24}>24</option>
                  <option value={30}>30</option>
                  <option value={36}>36</option>
                  <option value={42}>42</option>
                  <option value={48}>48</option>
                </select>
              </label>

              <label className="class-format-control">
                Colour
                <input
                  type="color"
                  value={classNameColor}
                  onChange={(event) => setClassNameColor(event.target.value)}
                />
              </label>

              <label className="class-format-control">
                <input
                  type="checkbox"
                  checked={classNameBold}
                  onChange={(event) => setClassNameBold(event.target.checked)}
                />
                Bold
              </label>

              <label className="class-format-control">
                Alignment
                <select
                  value={classNameAlign}
                  onChange={(event) =>
                    setClassNameAlign(
                      event.target.value as "left" | "center" | "right",
                    )
                  }
                >
                  <option value="left">Left</option>
                  <option value="center">Centre</option>
                  <option value="right">Right</option>
                </select>
              </label>
              <button
                type="button"
                className="layout-button"
                onClick={() => arrangeDesks("rows")}
              >
                <LayoutGrid size={16} /> Rows
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={() => arrangeDesks("pairs")}
              >
                Pairs
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={() => arrangeDesks("u-shape")}
              >
                U-shape
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={savePlan}
              >
                Save Plan
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={() => fileInputRef.current?.click()}
              >
                Load Plan
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={() => exportPDF("quick")}
              >
                Quick PDF (1 Page)
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={() => exportPDF("detailed")}
              >
                Detailed PDF (2 Pages)
              </button>

              <button
                type="button"
                className="layout-button"
                onClick={resetPlan}
              >
                Reset Plan
              </button>

              <button
                type="button"
                className="add-desk-button"
                onClick={addDesk}
              >
                <Plus size={18} /> Add seat
              </button>
            </div>
            <div className="custom-label-controls">
              <input
                type="text"
                value={labelDraft}
                placeholder="Enter a label, e.g. Group 1..."
                onChange={(event) => setLabelDraft(event.target.value)}
              />

              <button
                type="button"
                className="layout-button"
                onClick={addLabel}
              >
                Add Text
              </button>

              {selectedLabel && (
                <>
                  <input
                    type="text"
                    value={selectedLabel.text}
                    onChange={(event) =>
                      updateLabel(selectedLabel.id, {
                        text: event.target.value,
                      })
                    }
                    placeholder="Edit selected label"
                  />

                  <label>
                    Size
                    <select
                      value={selectedLabel.fontSize}
                      onChange={(event) =>
                        updateLabel(selectedLabel.id, {
                          fontSize: Number(event.target.value),
                        })
                      }
                    >
                      <option value={16}>16</option>
                      <option value={20}>20</option>
                      <option value={22}>22</option>
                      <option value={26}>26</option>
                      <option value={30}>30</option>
                      <option value={36}>36</option>
                    </select>
                  </label>

                  <label>
                    Colour
                    <input
                      type="color"
                      value={selectedLabel.color}
                      onChange={(event) =>
                        updateLabel(selectedLabel.id, {
                          color: event.target.value,
                        })
                      }
                    />
                  </label>

                  <label>
                    <input
                      type="checkbox"
                      checked={selectedLabel.bold}
                      onChange={(event) =>
                        updateLabel(selectedLabel.id, {
                          bold: event.target.checked,
                        })
                      }
                    />
                    Bold
                  </label>

                  <button
                    type="button"
                    className="remove-desk-button"
                    onClick={deleteSelectedLabel}
                  >
                    Delete label
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="classroom-canvas">
            <Stage ref={stageRef} width={STAGE_WIDTH} height={STAGE_HEIGHT}>
              <Layer>
                <Rect
                  x={10}
                  y={10}
                  width={STAGE_WIDTH - 20}
                  height={STAGE_HEIGHT - 20}
                  fill="#f8fafc"
                  stroke="#cbd5e1"
                  strokeWidth={3}
                  cornerRadius={12}
                />

                <Group
                  x={frontPosition.x}
                  y={frontPosition.y}
                  draggable
                  onDragEnd={(event) =>
                    setFrontPosition({
                      x: event.target.x(),
                      y: event.target.y(),
                    })
                  }
                >
                  <Rect
                    width={400}
                    height={12}
                    fill="#64748b"
                    cornerRadius={4}
                  />
                  <Text
                    y={20}
                    width={400}
                    text="FRONT OF CLASSROOM"
                    fontSize={13}
                    fill="#64748b"
                    align="center"
                  />
                </Group>
                <Group
                  x={doorPosition.x}
                  y={doorPosition.y}
                  draggable
                  onDragEnd={(event) =>
                    setDoorPosition({
                      x: event.target.x(),
                      y: event.target.y(),
                    })
                  }
                >
                  <Rect
                    width={120}
                    height={50}
                    fill="#8b5a2b"
                    cornerRadius={5}
                  />

                  <Text
                    y={15}
                    width={120}
                    text="DOOR"
                    fontSize={14}
                    fill="white"
                    align="center"
                  />
                </Group>

                <Group
                  x={classNamePosition.x}
                  y={classNamePosition.y}
                  draggable
                  onDragEnd={(event) =>
                    setClassNamePosition({
                      x: event.target.x(),
                      y: event.target.y(),
                    })
                  }
                >
                  <Text
                    text={className || "CLASS NAME"}
                    width={500}
                    fontSize={classNameFontSize}
                    fontStyle={classNameBold ? "bold" : "normal"}
                    fill={classNameColor}
                    align={classNameAlign}
                  />
                </Group>

                {labels.map((label) => (
                  <Group
                    key={label.id}
                    x={label.x}
                    y={label.y}
                    draggable
                    onClick={() => setSelectedLabelId(label.id)}
                    onTap={() => setSelectedLabelId(label.id)}
                    onDragEnd={(event) =>
                      updateLabel(label.id, {
                        x: event.target.x(),
                        y: event.target.y(),
                      })
                    }
                  >
                    <Text
                      text={label.text}
                      fontSize={label.fontSize}
                      fontStyle={label.bold ? "bold" : "normal"}
                      fill={label.color}
                      padding={6}
                    />
                  </Group>
                ))}
                {labels.map((label) => (
                  <Group
                    key={label.id}
                    x={label.x}
                    y={label.y}
                    draggable
                    onClick={() => setSelectedLabelId(label.id)}
                    onTap={() => setSelectedLabelId(label.id)}
                    onDragEnd={(event) =>
                      updateLabel(label.id, {
                        x: event.target.x(),
                        y: event.target.y(),
                      })
                    }
                  >
                    {selectedLabelId === label.id && (
                      <Rect
                        width={Math.max(
                          label.text.length * label.fontSize * 0.65 + 12,
                          40,
                        )}
                        height={label.fontSize + 16}
                        fill="#dbeafe"
                        stroke="#2563eb"
                        strokeWidth={2}
                        cornerRadius={4}
                      />
                    )}

                    <Text
                      x={6}
                      y={6}
                      text={label.text}
                      fontSize={label.fontSize}
                      fontStyle={label.bold ? "bold" : "normal"}
                      fill={label.color}
                      padding={2}
                    />
                  </Group>
                ))}
                {desks.map((desk) => {
                  const student =
                    desk.studentIndex !== null
                      ? students[desk.studentIndex]
                      : undefined;

                  const name = student
                    ? getStudentName(student, desk.studentIndex!)
                    : "Empty seat";

                  const readingAge = student
                    ? getReadingSasAge(student, readingPeriod)
                    : "";

                  const senStatus = student
                    ? getField(student, "SEN Status Name")
                    : "";

                  const hml = student
                    ? getField(student, "HML - Baseline - 7 - Baseline")
                    : "";

                  const eal = student
                    ? isYes(getField(student, "English Additional Language"))
                    : false;

                  const sen = student ? hasSEN(student) : false;

                  const pupilPremium = student
                    ? isYes(getField(student, "Pupil Premium"))
                    : false;

                  const freeSchoolMeals = student
                    ? isYes(getField(student, "Free School Meal"))
                    : false;

                  return (
                    <Group
                      key={desk.id}
                      x={desk.x}
                      y={desk.y}
                      draggable
                      onClick={() => setSelectedDeskId(desk.id)}
                      onTap={() => setSelectedDeskId(desk.id)}
                      onDragEnd={(event) =>
                        moveDesk(desk.id, event.target.x(), event.target.y())
                      }
                    >
                      <Rect
                        width={DESK_WIDTH}
                        height={DESK_HEIGHT}
                        fill={
                          selectedDeskId === desk.id
                            ? "#dbeafe"
                            : student
                              ? "#ffffff"
                              : "#f1f5f9"
                        }
                        stroke={
                          selectedDeskId === desk.id ? "#2563eb" : "#94a3b8"
                        }
                        strokeWidth={selectedDeskId === desk.id ? 3 : 1.5}
                        cornerRadius={8}
                      />

                      <Text
                        x={5}
                        y={7}
                        width={DESK_WIDTH - 10}
                        text={name}
                        fontSize={13}
                        fontStyle="bold"
                        fill="#0f172a"
                        align="center"
                        ellipsis
                      />

                      <Text
                        x={5}
                        y={31}
                        width={DESK_WIDTH - 10}
                        text={student ? `RA: ${readingAge || "—"}` : "RA: —"}
                        fontSize={11}
                        fill="#334155"
                        align="center"
                      />

                      <Text
                        x={5}
                        y={47}
                        width={DESK_WIDTH - 10}
                        text={`SEN: ${student ? senStatus || "—" : "—"}   HML: ${hml || "—"}`}
                        fontSize={11}
                        fill="#334155"
                        align="center"
                      />

                      <Rect
                        x={15}
                        y={72}
                        width={24}
                        height={13}
                        fill={eal ? "#F58220" : "#E2E8F0"}
                        cornerRadius={3}
                      />
                      <Rect
                        x={45}
                        y={72}
                        width={24}
                        height={13}
                        fill={sen ? "#FFD629" : "#E2E8F0"}
                        cornerRadius={3}
                      />
                      <Rect
                        x={75}
                        y={72}
                        width={24}
                        height={13}
                        fill={pupilPremium ? "#70AD47" : "#E2E8F0"}
                        cornerRadius={3}
                      />
                      <Rect
                        x={105}
                        y={72}
                        width={24}
                        height={13}
                        fill={freeSchoolMeals ? "#5B9BD5" : "#E2E8F0"}
                        cornerRadius={3}
                      />
                    </Group>
                  );
                })}
              </Layer>
            </Stage>
          </div>

          <div className="colour-key">
            <span>
              <i className="key-eal" /> EAL
            </span>
            <span>
              <i className="key-sen" /> SEN
            </span>
            <span>
              <i className="key-pp" /> Pupil Premium
            </span>
            <span>
              <i className="key-fsm" /> Free School Meals
            </span>
          </div>

          <div className="classroom-footer">
            <span>{desks.length} seats available</span>
            <span>{seatedCount} students seated</span>
            <span>{desks.length - seatedCount} empty seats</span>
          </div>
        </main>

        <aside className="seating-sidebar">
          <div className="sidebar-heading">
            <h2>Seat settings</h2>
            <p>Select a seat to manage its student.</p>
          </div>

          {selectedDesk ? (
            <div className="desk-settings">
              <div className="selected-desk">
                <Armchair size={22} />
                <div>
                  <strong>Seat {selectedDesk.id}</strong>
                  <span>
                    {selectedDesk.studentIndex !== null
                      ? "Student assigned"
                      : "No student assigned"}
                  </span>
                </div>
              </div>

              <label htmlFor="student-assignment">Assign student</label>

              <select
                id="student-assignment"
                value={selectedDesk.studentIndex ?? ""}
                onChange={(event) => assignStudent(event.target.value)}
              >
                <option value="">No student assigned</option>
                {students.map((student, index) => (
                  <option key={index} value={index}>
                    {getStudentName(student, index)}
                    {getStudentId(student) ? ` (${getStudentId(student)})` : ""}
                  </option>
                ))}
              </select>

              {selectedDesk.studentIndex !== null && (
                <div className="move-student-control">
                  <label htmlFor="move-student-seat">
                    Move student to another seat
                  </label>

                  <select
                    id="move-student-seat"
                    defaultValue=""
                    onChange={(event) => {
                      if (event.target.value !== "") {
                        moveStudentToSeat(
                          selectedDesk.studentIndex!,
                          Number(event.target.value),
                        );
                      }
                    }}
                  >
                    <option value="">Choose destination seat</option>

                    {desks
                      .filter((desk) => desk.id !== selectedDesk.id)
                      .map((desk) => (
                        <option key={desk.id} value={desk.id}>
                          Seat {desk.id}
                          {desk.studentIndex !== null
                            ? " (Occupied — swap)"
                            : " (Empty)"}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              {selectedStudent && (
                <div className="selected-student-details">
                  <h3>Student information</h3>
                  <p>
                    <strong>Reading Age:</strong>{" "}
                    {getReadingSasAge(selectedStudent, readingPeriod) || "—"}
                  </p>

                  <p>
                    <strong>SEN:</strong>{" "}
                    {getField(selectedStudent, "SEN Status Name") || "—"}
                  </p>
                  <p>
                    <strong>HML:</strong>{" "}
                    {getField(
                      selectedStudent,
                      "HML - Baseline - 7 - Baseline",
                    ) || "—"}
                  </p>
                  <p>
                    <strong>SEN Need:</strong>{" "}
                    {getField(selectedStudent, "SEN Need Name") || "—"}
                  </p>
                  <p>
                    <strong>SEN Strategy 1:</strong>{" "}
                    {getField(selectedStudent, "UDF_SENST1") || "—"}
                  </p>
                  <p>
                    <strong>SEN Strategy 2:</strong>{" "}
                    {getField(selectedStudent, "UDF_SENST2") || "—"}
                  </p>
                </div>
              )}

              <button
                type="button"
                className="remove-desk-button"
                onClick={removeDesk}
              >
                <Trash2 size={17} /> Remove seat
              </button>
            </div>
          ) : (
            <div className="no-desk-selected">
              <Armchair size={30} />
              <p>Select a seat in the classroom to manage it.</p>
            </div>
          )}

          <div className="student-list-section">
            <h3>Unseated Students</h3>

            <div className="student-progress">
              <div className="progress-label">
                <span>Students seated</span>
                <strong>
                  {seatedCount}/{students.length}
                </strong>
              </div>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${(seatedCount / students.length) * 100}%`,
                  }}
                />
              </div>
            </div>

            <div className="student-list-tools">
              <input
                type="text"
                placeholder="Search name or Admission No..."
                value={studentSearch}
                onChange={(event) => setStudentSearch(event.target.value)}
              />

              <select
                value={studentFilter}
                onChange={(event) =>
                  setStudentFilter(
                    event.target.value as "all" | "seated" | "unseated",
                  )
                }
              >
                <option value="unseated">Unseated students</option>
                <option value="seated">Seated students</option>
                <option value="all">All students</option>
              </select>
            </div>

            <div className="class-list">
              {filteredStudents.length > 0 ? (
                filteredStudents.map((item) => (
                  <div className="class-list-item" key={item.index}>
                    <div>
                      <strong>{item.name}</strong>
                      {item.admissionNo && <span>{item.admissionNo}</span>}
                    </div>

                    <span
                      className={
                        item.isSeated
                          ? "student-status seated"
                          : "student-status unseated"
                      }
                    >
                      {item.isSeated ? "Seated" : "Unseated"}
                    </span>
                  </div>
                ))
              ) : (
                <p className="no-students-found">
                  No students match your search.
                </p>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Classroom information panels - these are not student seats. */}
      <section className="classroom-information">
        <div className="information-panel">
          <h2>SEN Strategies</h2>
          <p className="panel-description">Strategies imported from Bromcom.</p>

          {senStudents.some((item) => item.strategy1 || item.strategy2) ? (
            senStudents
              .filter((item) => item.strategy1 || item.strategy2)
              .map((item) => (
                <div className="sen-information-item" key={item.index}>
                  <strong>{item.name}</strong>
                  {item.strategy1 && <p>{item.strategy1}</p>}
                  {item.strategy2 && <p>{item.strategy2}</p>}
                </div>
              ))
          ) : (
            <p>No SEN strategies were supplied in the imported data.</p>
          )}

          <button
            type="button"
            className="layout-button"
            onClick={() => setShowStrategyEditor((previous) => !previous)}
          >
            {showStrategyEditor ? "Close editor" : "Add classroom strategy"}
          </button>

          {showStrategyEditor && (
            <div className="strategy-editor">
              <textarea
                value={manualStrategies}
                onChange={(event) => setManualStrategies(event.target.value)}
                placeholder="Write additional classroom strategies here..."
                rows={4}
              />
              <p className="panel-description">
                These notes are currently held in this page's state. Saving them
                permanently will be added later.
              </p>
            </div>
          )}
        </div>

        <div className="information-panel">
          <h2>SEN Needs</h2>
          <p className="panel-description">
            Needs recorded in the Bromcom SEN Need Name column.
          </p>

          {senStudents.filter((item) => item.need).length > 0 ? (
            senStudents
              .filter((item) => item.need)
              .map((item) => (
                <div className="sen-information-item" key={item.index}>
                  <strong>{item.name}</strong>
                  <p>{item.need}</p>
                </div>
              ))
          ) : (
            <p>No SEN needs were supplied in the imported data.</p>
          )}
        </div>

        <div className="information-panel">
          <h2>First Five</h2>
          <p className="panel-description">
            Select five students for your First Five group.
          </p>

          {firstFive.map((studentIndex, position) => (
            <div className="first-five-row" key={position}>
              <label htmlFor={`first-five-${position}`}>{position + 1}.</label>
              <select
                id={`first-five-${position}`}
                value={studentIndex ?? ""}
                onChange={(event) =>
                  updateFirstFive(position, event.target.value)
                }
              >
                <option value="">Choose a student</option>
                {students.map((student, index) => (
                  <option
                    key={index}
                    value={index}
                    disabled={
                      usedFirstFive.includes(index) && studentIndex !== index
                    }
                  >
                    {getStudentName(student, index)}
                  </option>
                ))}
              </select>
            </div>
          ))}
          <p className="panel-description">
            {usedFirstFive.length} of 5 students selected.
          </p>
        </div>
      </section>
    </div>
  );
}

export default SeatingEditor;
