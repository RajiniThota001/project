'use strict';

function computeGrade(total) {
  const score = Number(total);
  if (score >= 90) return { grade: 'O', gradePoint: 10, remark: 'Outstanding', passed: true };
  if (score >= 80) return { grade: 'A+', gradePoint: 9, remark: 'Excellent', passed: true };
  if (score >= 70) return { grade: 'A', gradePoint: 8, remark: 'Very Good', passed: true };
  if (score >= 60) return { grade: 'B+', gradePoint: 7, remark: 'Good', passed: true };
  if (score >= 50) return { grade: 'B', gradePoint: 6, remark: 'Above Average', passed: true };
  if (score >= 40) return { grade: 'C', gradePoint: 5, remark: 'Pass', passed: true };
  return { grade: 'F', gradePoint: 0, remark: 'Fail', passed: false };
}

function enrichResult(record) {
  const internalMarks = Math.max(0, Math.min(40, Number(record.internalMarks ?? 0)));
  const externalMarks = Math.max(0, Math.min(60, Number(record.externalMarks ?? 0)));
  const totalMarks = Number((internalMarks + externalMarks).toFixed(2));
  const { grade, gradePoint, remark, passed } = computeGrade(totalMarks);
  const credits = Number(record.credits ?? 3);
  return {
    ...record,
    internalMarks,
    externalMarks,
    totalMarks,
    maxMarks: 100,
    percentage: totalMarks,
    grade,
    gradePoint,
    remark,
    passed: internalMarks >= 14 && externalMarks >= 21 && passed,
    credits,
  };
}

function computeGpa(results) {
  if (!Array.isArray(results) || results.length === 0) return 0;
  let totalCredits = 0;
  let weightedPoints = 0;
  for (const r of results) {
    const cr = Number(r.credits || 3);
    totalCredits += cr;
    weightedPoints += cr * Number(r.gradePoint || 0);
  }
  return totalCredits > 0 ? Number((weightedPoints / totalCredits).toFixed(2)) : 0;
}

module.exports = {
  computeGrade,
  enrichResult,
  computeGpa,
};
