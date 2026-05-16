// queries/part3_agregations.js
// Викоання: mongosh --file queries/part3_aggregations.js

db = db.getSiblingDB('spotify');

console.log("\n┌────────────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 1: Рейтинг топ-10 найпопулярніших авторів ✦ │");
console.log("└────────────────────────────────────────────────────────┘");

const topArtists = db.tracks.aggregate([
    {
        // 1. Deconstruct the artists array to evaluate each performer individually
        $unwind: "$artists"
    },
    {
        // 2. Group documents by artist name and calculate core metrics
        $group: {
            _id: "$artists",
            track_count: { $sum: 1 }, // Total tracks counter
            avg_popularity: { $avg: "$popularity" } // Calculated average popularity score
        }
    },
    {
        // 3. Filter: keep only performers with a substantial catalog (5+ tracks)
        $match: {
            track_count: { $gte: 5 }
        }
    },
    {
        // 4. Sort by average popularity in descending order
        $sort: {
            avg_popularity: -1
        }
    },
    {
        // 5. Restrict the output to the top 10 results
        $limit: 10
    },
    {
        // 6. Format the output schema and round statistical averages
        $project: {
            _id: 0,
            artist_name: "$_id",
            avg_popularity: { $round: ["$avg_popularity", 2] }, // Round to 2 decimal places
            track_count: 1
        }
    }
]);

// Print out results using standard JSON formatting
topArtists.forEach(printjson);


console.log("\n┌─────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 2: Сегментація за настроєм ✦ │");
console.log("└─────────────────────────────────────────┘");

const moodDistribution = db.tracks.aggregate([
    {
        // 1. Evaluate audio features and assign conditional mood categories
        $project: {
            mood: {
                $switch: {
                    branches: [
                        {
                            // Happy: valence >= 0.5 AND energy >= 0.5
                            case: {
                                $and: [
                                    { $gte: ["$audio_features.valence", 0.5] },
                                    { $gte: ["$audio_features.energy", 0.5] }
                                ]
                            },
                            then: "happy"
                        },
                        {
                            // Angry: valence < 0.5 AND energy >= 0.5
                            case: {
                                $and: [
                                    { $lt: ["$audio_features.valence", 0.5] },
                                    { $gte: ["$audio_features.energy", 0.5] }
                                ]
                            },
                            then: "angry"
                        },
                        {
                            // Calm: valence >= 0.5 AND energy < 0.5
                            case: {
                                $and: [
                                    { $gte: ["$audio_features.valence", 0.5] },
                                    { $lt: ["$audio_features.energy", 0.5] }
                                ]
                            },
                            then: "calm"
                        },
                        {
                            // Sad: valence < 0.5 AND energy < 0.5
                            case: {
                                $and: [
                                    { $lt: ["$audio_features.valence", 0.5] },
                                    { $lt: ["$audio_features.energy", 0.5] }
                                ]
                            },
                            then: "sad"
                        }
                    ],
                    default: "unknown"
                }
            }
        }
    },
    {
        // 2. Group tracking data by the newly injected mood field
        $group: {
            _id: "$mood",
            count: { $sum: 1 }
        }
    },
    {
        // 3. Format final field names for presentation
        $project: {
            _id: 0,
            mood: "$_id",
            count: 1
        }
    },
    {
        // 4. Sort segments by volume from highest to lowest
        $sort: { count: -1 }
    }
]);

// Output results as an organized terminal table
console.table(moodDistribution.toArray());


console.log("\n┌────────────────────────────────────────────────────────┐");
console.log("│ ✦ ЗАВДАННЯ 3: Найбільш ритмічні та танцювальні стилі ✦ │");
console.log("└────────────────────────────────────────────────────────┘");

const danceableGenres = db.tracks.aggregate([
    {
        // 1. Group by genre and compute averaged emotional and rhythmic baselines
        $group: {
            _id: "$track_genre",
            tracks_count: { $sum: 1 },
            avg_danceability: { $avg: "$audio_features.danceability" },
            avg_energy: { $avg: "$audio_features.energy" },
            avg_valence: { $avg: "$audio_features.valence" }
        }
    },
    {
        // 2. Filter groups to guarantee statistical relevance (at least 100 tracks per genre)
        $match: {
            tracks_count: { $gte: 100 }
        }
    },
    {
        // 3. Clean up the schema and round calculated floating points
        $project: {
            _id: 0,
            genre: "$_id",
            tracks_count: 1,
            avg_danceability: { $round: ["$avg_danceability", 3] },
            avg_energy: { $round: ["$avg_energy", 3] },
            avg_valence: { $round: ["$avg_valence", 3] }
        }
    },
    {
        // 4. Sort genres based on danceability index in descending order
        $sort: { avg_danceability: -1 }
    },
    {
        // 5. Slice the array to examine the top 15 genres
        $limit: 15
    }
]);

// Display structured analytical metrics in a clean table format
console.table(danceableGenres.toArray());