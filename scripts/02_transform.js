// scripts/02_transform.js
// Запуск: mongosh "URL" --file scripts/02_transform.js

// Initialize database connection to the target DB
db = db.getSiblingDB('spotify');

console.log("=== Initialization: Starting Data Transformation Pipeline ===");

// Ensure idempotency by dropping the existing target collection
if (db.tracks.exists()) {
    db.tracks.drop();
    console.log("Status: Cleaned up the target 'tracks' collection.");
}

// Source collection containing the imported raw CSV data
const sourceCollection = 'tracks_raw';

console.log(`Status: Processing raw documents from '${sourceCollection}'...`);

db[sourceCollection].aggregate([
    {
        // Stage 1: Restructure schema, isolate audio features, and inject calculated metrics
        $project: {
            _id: 0, // Generate fresh ObjectIds for the new collection
            track_id: 1,
            track_name: 1,
            album_name: 1,
            explicit: 1,
            popularity: 1,
            duration_ms: 1,
            track_genre: 1,

            // Retain original string for the array-mapping stage
            artists_raw: "$artists",

            // Consolidate technical audio metrics into a structured sub-document
            audio_features: {
                danceability: "$danceability",
                energy: "$energy",
                loudness: "$loudness",
                speechiness: "$speechiness",
                acousticness: "$acousticness",
                instrumentalness: "$instrumentalness",
                liveness: "$liveness",
                valence: "$valence",
                tempo: "$tempo",
                key: "$key",
                mode: "$mode",
                time_signature: "$time_signature"
            },

            // Convert milliseconds to seconds, rounded to one decimal place
            duration_sec: {
                $round: [{ $divide: ["$duration_ms", 1000] }, 1]
            },

            // Segment tracks into performance tiers based on popularity score
            popularity_tier: {
                $cond: {
                    if: { $gte: ["$popularity", 70] },
                    then: "high",
                    else: {
                        $cond: {
                            if: { $gte: ["$popularity", 40] },
                            then: "medium",
                            else: "low"
                        }
                    }
                }
            }
        }
    },
    {
        // Stage 2: Tokenize the raw artists string into a clean, whitespace-trimmed array
        $addFields: {
            artists: {
                $map: {
                    input: { $split: ["$artists_raw", ";"] },
                    as: "artist",
                    in: { $trim: { input: "$$artist" } }
                }
            }
        }
    },
    {
        // Stage 3: Purge intermediate fields to maintain a clean schema
        $project: {
            artists_raw: 0
        }
    },
    {
        // Stage 4: Materialize the pipeline results into the final collection
        $out: "tracks"
    }
]);

console.log("=== Success: Data transformation pipeline executed ===");

// Verification block to validate output metrics and schema integrity
const totalTracks = db.tracks.countDocuments();
console.log(`\nMetrics: Total processed documents in 'tracks': ${totalTracks}`);

console.log("\nSchema Validation: Previewing a sample transformed document:");
const sampleDoc = db.tracks.findOne();
printjson(sampleDoc);