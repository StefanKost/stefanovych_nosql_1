// queries/part4_indexes.js
// Execution command: mongosh "mongodb://localhost:27017/spotify" --file queries/part4_indexes.js

db = db.getSiblingDB('spotify');

console.log("\n┌────────────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 1: Аналітика та оптимізація швидкодії ✦     │");
console.log("└────────────────────────────────────────────────────────┘");

// 1. Analyze execution plan WITHOUT indexes
console.log("\n─── [1] План виконання до створення індексу (COLLSCAN):");
const explainBefore = db.tracks.find({
    track_genre: "pop",
    "audio_features.danceability": { $gte: 0.7 }
}).sort({ popularity: -1 }).explain("executionStats");

printjson({
    executionSuccess: explainBefore.executionStats.executionSuccess,
    nReturned: explainBefore.executionStats.nReturned,
    totalKeysExamined: explainBefore.executionStats.totalKeysExamined,
    totalDocsExamined: explainBefore.executionStats.totalDocsExamined,
    executionTimeMillis: explainBefore.executionStats.executionTimeMillis,
    winningPlan: explainBefore.queryPlanner.winningPlan.stage
});

// 2. Build compound index applying the ESR rule:
// Equality (track_genre) -> Sort (popularity) -> Range (danceability)
console.log("\n─── [2] Процес побудови композитного індексу (ESR rule)...");
db.tracks.createIndex({
    "track_genre": 1,
    "popularity": -1,
    "audio_features.danceability": 1
});

// 3. Analyze execution plan AFTER index generation
console.log("\n─── [3] Новий план виконання з оптимізацією (IXSCAN):");
const explainAfter = db.tracks.find({
    track_genre: "pop",
    "audio_features.danceability": { $gte: 0.7 }
}).sort({ popularity: -1 }).explain("executionStats");

printjson({
    executionSuccess: explainAfter.executionStats.executionSuccess,
    nReturned: explainAfter.executionStats.nReturned,
    totalKeysExamined: explainAfter.executionStats.totalKeysExamined,
    totalDocsExamined: explainAfter.executionStats.totalDocsExamined,
    executionTimeMillis: explainAfter.executionStats.executionTimeMillis,
    winningPlan: explainAfter.queryPlanner.winningPlan.stage // Should be IXSCAN
});


console.log("\n┌────────────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 2: Налаштування індексів фонової музики ✦   │");
console.log("└────────────────────────────────────────────────────────┘");

// 1. Generate compound index prioritizing high selectivity fields
console.log("\n─── [1] Створення індексу для (explicit + instrumentalness + speechiness)...");
db.tracks.createIndex({
    "explicit": 1,
    "audio_features.instrumentalness": 1,
    "audio_features.speechiness": 1
});

// 2. Test execution context using initial criteria
const focusQuery = {
    explicit: false,
    "audio_features.instrumentalness": { $gt: 0.5 },
    "audio_features.speechiness": { $lt: 0.1 }
};

// 3. Evaluate query plan routing efficiency
console.log("─── [2] Моніторинг використання створеного індексу:");
const explainFocus = db.tracks.find(focusQuery).explain("executionStats");

// Print out performance metrics
printjson({
    winningPlanStage: explainFocus.queryPlanner.winningPlan.stage, // Should be IXSCAN
    indexName: explainFocus.queryPlanner.winningPlan.inputStage.indexName,
    keysExamined: explainFocus.executionStats.totalKeysExamined,
    docsExamined: explainFocus.executionStats.totalDocsExamined,
    executionTime: explainFocus.executionStats.executionTimeMillis + "ms"
});


console.log("\n┌────────────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 3: Валідація покривних запитів (Covered) ✦  │");
console.log("└────────────────────────────────────────────────────────┘");

// Guarantee index availability before tests
db.tracks.createIndex({
    "track_genre": 1,
    "popularity": -1,
    "audio_features.danceability": 1
});

// 1. Execute test WITHOUT field projection (Not covered)
console.log("\n─── [Тест 1] Виконання запиту без використання проєкції:");
const notCovered = db.tracks.find({
    track_genre: "pop",
    popularity: { $gte: 70 }
}).explain("executionStats");

console.log(" ║ Поточний етап:", notCovered.executionStats.executionStages.stage);
// Expected: FETCH (Reading actual data files from storage)
console.log(" ║ Покривний запит:", notCovered.executionStats.executionStages.totalDocsExamined === 0);

// 2. Execute test WITH accurate projection (Covered Query)
console.log("\n─── [Тест 2] Оптимізований запит із проєкцією виключно полів індексу:");
const covered = db.tracks.find(
    {
        track_genre: "pop",
        popularity: { $gte: 70 }
    },
    {
        _id: 0,
        track_genre: 1,
        popularity: 1
    }
).explain("executionStats");

const stats = covered.executionStats;
console.log(" ║ Поточний етап:", stats.executionStages.stage);
// Expected: IXSCAN (Index Only Scan)
console.log(" ║ Оброблено фізичних документів:", stats.totalDocsExamined);
// Should be 0! (Indicates the engine skipped document fetches completely)

if (stats.totalDocsExamined === 0) {
    console.log(" ║ Результат: Запит успішно став ПОВНІСТЮ ПОКРИВНИМ.");
} else {
    console.log(" ║ Результат: Запит НЕ пройшов валідацію покриття.");
}