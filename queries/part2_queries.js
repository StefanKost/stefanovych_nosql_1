// queries/part2_queries.js
// Викоання: mongosh --file queries/part2_queries.js

db = db.getSiblingDB('spotify');

console.log("\n┌────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 1: Плейлист для вечірки ✦   │");
console.log("└────────────────────────────────────────┘");

// Filter tracks using embedded document fields and numerical ranges
const partyTracks = db.tracks.find({
    // Filter by embedded audio metrics using dot notation
    "audio_features.danceability": {$gt: 0.7},
    "audio_features.energy": {$gt: 0.7},

    // Filter by duration range in milliseconds (180k - 300k ms)
    duration_ms: {
        $gte: 180000,
        $lte: 300000
    }
}, {
    // Projection: return only specific fields to verify the criteria
    _id: 0,
    track_name: 1,
    artists: 1,
    "audio_features.danceability": 1,
    "audio_features.energy": 1,
    duration_ms: 1
}).limit(5); // Cap output at 5 results for better readability

// Output query results
if (partyTracks.hasNext()) {
    partyTracks.forEach(printjson);
} else {
    console.log(" [!] Жодного треку за вказаними параметрами не знайдено.");
}


console.log("\n┌────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 2: Топ-20 лідерів естради ✦ │");
console.log("└────────────────────────────────────────┘");

const partyArtists = db.tracks.aggregate([
    {
        // Deconstruct the artists array field to output a document
        // for each individual artist in the array
        $unwind: "$artists"
    },
    {
        // Group documents by unique artist name and calculate aggregate metrics
        $group: {
            _id: "$artists",
            total_tracks: {$sum: 1},
            min_popularity: {$min: "$popularity"},
            avg_popularity: {$avg: "$popularity"}
        }
    },
    {
        // Filter groups based on track volume and baseline popularity threshold
        $match: {
            total_tracks: {$gte: 3},
            min_popularity: {$gte: 60}
        }
    },
    {
        // Format the output schema and round statistical averages
        $project: {
            _id: 0,
            artist_name: "$_id",
            total_tracks: 1,
            min_popularity: 1,
            avg_popularity: {$round: ["$avg_popularity", 1]}
        }
    },
    {
        // Sort the results by average popularity in descending order
        $sort: {avg_popularity: -1}
    },
    {
        // Restrict the final output to the top 20 artists
        $limit: 20
    }
]);

// Output aggregation results
if (partyArtists.hasNext()) {
    partyArtists.forEach(printjson);
} else {
    console.log(" [!] Виконавців за такими критеріями не виявлено.");
}


console.log("\n┌───────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 3: Аналіз аномального темпу в жанрах ✦ │");
console.log("└───────────────────────────────────────────────────┘");

const outlierTracks = db.tracks.aggregate([
    {
        // Stage 1: Group by genre, compute statistical baseline, and collect documents
        $group: {
            _id: "$track_genre",
            avg_tempo: {$avg: "$audio_features.tempo"},
            std_dev: {$stdDevPop: "$audio_features.tempo"},
            // Collect subset fields into an array for subsequent processing
            all_tracks: {
                $push: {
                    _id: "$_id",
                    track_name: "$track_name",
                    popularity: "$popularity",
                    artists: "$artists",
                    audio_features: {tempo: "$audio_features.tempo"}
                }
            }
        }
    },
    {
        // Stage 2: Calculate the statistical upper boundary threshold (+2 Standard Deviations)
        $addFields: {
            outlier_threshold: {
                $add: ["$avg_tempo", {$multiply: [2, "$std_dev"]}]
            }
        }
    },
    {
        // Stage 3: Isolate statistical outliers using array filtering and format output fields
        $project: {
            _id: 0,
            genre: "$_id",
            avg_tempo: {$round: ["$avg_tempo", 1]},
            outlier_threshold: {$round: ["$outlier_threshold", 2]},
            outlier_tracks: {
                $filter: {
                    input: "$all_tracks",
                    as: "track",
                    cond: {$gt: ["$$track.audio_features.tempo", "$outlier_threshold"]}
                }
            }
        }
    },
    {
        // Stage 4: Exclude genres that contain no statistical outlier tracks
        $match: {
            "outlier_tracks.0": {$exists: true}
        }
    },
    {
        // Sort alphabetically by genre name for orderly presentation
        $sort: {genre: 1}
    }
]);

// Output outlier aggregation results
if (outlierTracks.hasNext()) {
    outlierTracks.forEach(printjson);
} else {
    console.log(" [!] Жанрів з аномальними відхиленнями не знайдено.");
}


console.log("\n┌──────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 4: Фонова музика для концентрації ✦   │");
console.log("└──────────────────────────────────────────────────┘");

const focusTracks = db.tracks.find({
    // 1. Quieter tracks (Loudness measured in dB, generally from -60 to 0)
    "audio_features.loudness": {$lt: -10},

    // 2. Low speech presence (minimal spoken word/vocals)
    "audio_features.speechiness": {$lt: 0.1},

    // 3. High instrumental profile (values closer to 1.0 indicate non-vocal tracks)
    "audio_features.instrumentalness": {$gt: 0.5},

    // 4. Exclude tracks marked with explicit content
    explicit: false
}, {
    // Projection configuration for clean terminal output
    _id: 0,
    track_name: 1,
    artists: 1,
    track_genre: 1,
    "audio_features.loudness": 1,
    "audio_features.instrumentalness": 1
})
    .sort({"audio_features.instrumentalness": -1}) // Prioritize purely instrumental tracks first
    .limit(10); // Return top 10 relevant matches

// Verify data existence and print customized results
if (focusTracks.hasNext()) {
    focusTracks.forEach(track => {
        print(` ║ Мелодія: "${track.track_name}" | Артист: ${track.artists.join(", ")} | СТИЛЬ: ${track.track_genre}`);
    });
} else {
    console.log(" [!] Відповідних інструментальних композицій не виявлено.");
}