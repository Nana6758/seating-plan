import { useNavigate } from "react-router-dom";
import { useState, type ChangeEvent } from "react";
import Papa from "papaparse";
import { logout } from "../services/auth";

import {
  Upload,
  FileSpreadsheet,
  Users,
  AlertCircle,
  CheckCircle2,
  X,
} from "lucide-react";

import "./ImportStudents.css";

type StudentRecord = Record<string, string>;

const EXPECTED_OPTIONAL_COLUMNS = [
  "AdmissionNo",
  "UPN",
  "Class",
  "Tutor Group",
  "Sex",
  "English Additional Language",
  "Pupil Premium",
  "LookedAfter",
  "SEN Need Name",
  "SEN Status Name",
  "HML - Baseline - 7 - Baseline",
  "Date Of Birth",
  "English Proficiency",
  "Free School Meal",
  "Home Language",
  "Attendance Percentage AM/PM",
  "SAS - Autumn 2 - 10 - Reading",
  "UDF_SENST1",
  "UDF_SENST2",
];

const normaliseColumn = (value: string) =>
  value.toLowerCase().replace(/[^a-z0-9]/g, "");

function ImportStudents() {
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [columns, setColumns] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  const [importReport, setImportReport] = useState<{
    present: string[];
    missing: string[];
  } | null>(null);

  // Handle CSV file upload
  const handleFileUpload = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];

    if (!file) return;

    // Reset previous import
    setErrors([]);
    setStudents([]);
    setColumns([]);
    setFileName("");

    setImportReport(null);

    // Check file type
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setErrors(["Please select a CSV file exported from Bromcom."]);
      event.target.value = "";
      return;
    }

    setLoading(true);

    // Read and process CSV file
    Papa.parse<StudentRecord>(file, {
      header: true,
      skipEmptyLines: "greedy",

      transformHeader: (header) => header.trim(),

      complete: (results) => {
        const headers = results.meta.fields ?? [];

        const importedStudents = results.data.filter((student) =>
          Object.values(student).some(
            (value) => String(value ?? "").trim() !== "",
          ),
        );

        const parsingErrors = results.errors.map(
          (error) => `Row ${error.row ?? "unknown"}: ${error.message}`,
        );

        if (headers.length === 0) {
          setErrors(["The CSV file does not contain any column headings."]);
          setLoading(false);
          return;
        }

        // Check that the required Students column exists
        const hasStudentsColumn = headers.some(
          (header) => normaliseColumn(header) === normaliseColumn("Students"),
        );

        if (!hasStudentsColumn) {
          setErrors([
            'The CSV file is missing the required "Students" column. Please check your Bromcom export.',
          ]);
          setLoading(false);
          return;
        }

        // Check which optional Bromcom columns are available
        const presentColumns = EXPECTED_OPTIONAL_COLUMNS.filter(
          (expectedColumn) =>
            headers.some(
              (header) =>
                normaliseColumn(header) === normaliseColumn(expectedColumn),
            ),
        );

        const missingColumns = EXPECTED_OPTIONAL_COLUMNS.filter(
          (expectedColumn) => !presentColumns.includes(expectedColumn),
        );

        setImportReport({
          present: presentColumns,
          missing: missingColumns,
        });

        if (importedStudents.length === 0) {
          setErrors(["No student records were found in this CSV file."]);
          setLoading(false);
          return;
        }

        setColumns(headers);
        setStudents(importedStudents);
        setFileName(file.name);
        setErrors(parsingErrors);
        setLoading(false);
      },

      error: (error) => {
        setErrors([error.message]);
        setLoading(false);
      },
    });
  };

  // Remove imported file and reset the page
  const clearImport = () => {
    setStudents([]);
    setColumns([]);
    setFileName("");
    setErrors([]);

    setImportReport(null);

    const fileInput = document.getElementById(
      "csv-upload",
    ) as HTMLInputElement | null;

    if (fileInput) {
      fileInput.value = "";
    }
  };

  // Continue to seating editor
  const goToSeatingEditor = () => {
    navigate("/seating-editor", {
      state: { students },
    });
  };

  return (
    <div className="import-page">
      {/* Page heading */}
      <div className="import-header">
        <div>
          <p className="page-eyebrow">CLASSROOM MANAGEMENT</p>

          <h1>Import students</h1>

          <p>
            Upload your Bromcom class list to begin creating your seating plan.
          </p>
        </div>

        <button
          type="button"
          className="continue-button"
          onClick={handleLogout}
        >
          Logout
        </button>
      </div>

      {/* CSV upload card */}
      <div className="import-card">
        <div className="import-icon">
          <FileSpreadsheet size={28} />
        </div>

        <h2>Upload Bromcom CSV</h2>

        <p className="upload-description">
          Select a CSV file containing your student information. Your column
          headings will be detected automatically.
        </p>

        <label className="upload-area" htmlFor="csv-upload">
          <Upload size={30} />

          <span className="upload-main-text">
            Click to select your CSV file
          </span>

          <span className="upload-sub-text">CSV files only</span>

          <input
            id="csv-upload"
            type="file"
            accept=".csv,text/csv"
            onChange={handleFileUpload}
            disabled={loading}
          />
        </label>

        {/* Loading message */}
        {loading && (
          <p className="loading-message">Reading student records...</p>
        )}

        {/* Successful file upload */}
        {fileName && (
          <div className="file-success">
            <CheckCircle2 size={19} />

            <div>
              <strong>{fileName}</strong>
              <span>File successfully processed</span>
            </div>

            <button
              type="button"
              onClick={clearImport}
              aria-label="Remove imported file"
            >
              <X size={19} />
            </button>
          </div>
        )}

        {/* Bromcom column validation report */}
        {importReport && (
          <div className="import-report">
            <h3>Column validation report</h3>

            <div className="report-summary">
              <p>
                <CheckCircle2 size={17} />
                <strong>{importReport.present.length}</strong>
                Optional columns found
              </p>

              <p>
                <AlertCircle size={17} />
                <strong>{importReport.missing.length}</strong>
                Optional columns missing
              </p>
            </div>

            <div className="report-columns">
              <div>
                <h4>Columns found</h4>

                {importReport.present.length > 0 ? (
                  <ul>
                    {importReport.present.map((column) => (
                      <li key={column}>{column}</li>
                    ))}
                  </ul>
                ) : (
                  <p>No optional columns found.</p>
                )}
              </div>

              <div>
                <h4>Columns missing</h4>

                {importReport.missing.length > 0 ? (
                  <ul>
                    {importReport.missing.map((column) => (
                      <li key={column}>{column}</li>
                    ))}
                  </ul>
                ) : (
                  <p>All expected optional columns are present.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Import errors */}
        {errors.length > 0 && (
          <div className="import-errors" role="alert">
            <AlertCircle size={19} />

            <div>
              <strong>Import messages</strong>

              <ul>
                {errors.map((message, index) => (
                  <li key={index}>{message}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Student records preview */}
      {students.length > 0 && (
        <div className="student-preview">
          <div className="preview-header">
            <div>
              <h2>Student records</h2>
              <p>Review your imported class list.</p>
            </div>

            <div className="student-count">
              <Users size={19} />

              <strong>{students.length}</strong>

              <span>Students</span>
            </div>
          </div>

          {/* Student data table */}
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>#</th>

                  {columns.map((column) => (
                    <th key={column}>{column}</th>
                  ))}
                </tr>
              </thead>

              <tbody>
                {students.slice(0, 10).map((student, index) => (
                  <tr key={index}>
                    <td>{index + 1}</td>

                    {columns.map((column) => (
                      <td key={column}>{student[column] ?? ""}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Preview information */}
          {students.length > 10 && (
            <p className="preview-note">
              Showing the first 10 of {students.length} students. All records
              have been read.
            </p>
          )}

          {/* Action buttons */}
          <div className="preview-actions">
            <button
              type="button"
              className="continue-button"
              onClick={goToSeatingEditor}
            >
              Continue to seating editor
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default ImportStudents;
