export function getTargetProgressSummary(period) {
    const goal = Number(period?.goal);
    const actual = Number(period?.actual);
    const safeGoal = Number.isFinite(goal) && goal > 0 ? goal : 0;
    const safeActual = Number.isFinite(actual) && actual > 0 ? actual : 0;
    const percentage = safeGoal ? (safeActual / safeGoal) * 100 : 0;

    return {
        actual: safeActual,
        goal: safeGoal,
        percentage,
        remaining: Math.max(safeGoal - safeActual, 0),
        excess: Math.max(safeActual - safeGoal, 0),
        achieved: safeGoal > 0 && safeActual >= safeGoal,
    };
}
