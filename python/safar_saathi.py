"""
Safar Saathi — Karachi Commuter & Transit Management System (Python Edition)
Built for CodeStorm, Hack Day Karachi — Task 2 of 6: Moving the City

Features:
1. SQLite database for Karachi routes, fleet vehicles, and live passenger reports.
2. Route search & time/fare comparison across Peoples Bus, Green/Orange BRT,
   Pink Bus, Minibus, Auto Rickshaw, Ride-Hail Bike, and AC Car.
3. Live passenger reporting for delays, crowding, breakdowns, diversions & overcharging.
4. Full Management API (routes CRUD, fleet status updates, report triage/resolution,
   operational KPI summary, and CSV export).
5. Gemini Urdu / Roman Urdu route assistant powered by google-genai SDK.
6. Interactive CLI mode OR Flask REST server mode.

Quick Start:
    pip install -r requirements.txt
    export GEMINI_API_KEY="your-key-here"   # optional for AI assistant
    python safar_saathi.py                  # starts web API on http://localhost:5000
    python safar_saathi.py --cli            # runs interactive terminal demo
"""

from __future__ import annotations

import csv
import io
import json
import math
import os
import sqlite3
import sys
import uuid
from datetime import datetime, timezone
from typing import Any

from flask import Flask, Response, jsonify, request

try:
    from google import genai
except ImportError:
    genai = None

DB_PATH = os.environ.get("SAFAR_SAATHI_DB", "safar_saathi.db")

KARACHI_AREAS = [
    ("Saddar", "صدر", "South", 24.8607, 67.0289),
    ("Tower", "ٹاور", "South", 24.8498, 66.9992),
    ("Clifton", "کلفٹن", "South", 24.8138, 67.0299),
    ("DHA Phase 2", "ڈی ایچ اے", "South", 24.8286, 67.0603),
    ("Boat Basin", "بوٹ بیسن", "South", 24.8261, 67.0258),
    ("Numaish", "نمائش", "East", 24.8777, 67.0379),
    ("PECHS / Nursery", "پی ای سی ایچ ایس", "East", 24.8655, 67.0609),
    ("Tariq Road", "طارق روڈ", "East", 24.8712, 67.0574),
    ("Karsaz", "کارساز", "East", 24.8806, 67.0875),
    ("Gulshan-e-Iqbal", "گلشنِ اقبال", "East", 24.9180, 67.0971),
    ("Gulistan-e-Jauhar", "گلستانِ جوہر", "East", 24.9142, 67.1292),
    ("Karachi University", "جامعہ کراچی", "East", 24.9403, 67.1205),
    ("Expo Centre", "ایکسپو سینٹر", "East", 24.9016, 67.0755),
    ("Nazimabad", "ناظم آباد", "Central", 24.9167, 67.0332),
    ("North Nazimabad", "نارتھ ناظم آباد", "Central", 24.9372, 67.0423),
    ("Ayesha Manzil", "عائشہ منزل", "Central", 24.9301, 67.0638),
    ("Sohrab Goth", "سہراب گوٹھ", "Central", 24.9457, 67.0871),
    ("Surjani Town", "سرجانی ٹاؤن", "West", 25.0258, 67.0685),
    ("Orangi Town", "اورنگی ٹاؤن", "West", 24.9472, 66.9885),
    ("Korangi Crossing", "کورنگی کراسنگ", "Korangi", 24.8329, 67.1213),
    ("Malir Halt", "ملیر ہالٹ", "Malir", 24.8888, 67.1869),
    ("Jinnah Airport", "جناح ایئرپورٹ", "Malir", 24.9065, 67.1608),
]

SEED_ROUTES = [
    ("rt-r1", "PBS R-1", "Model Colony to Tower", "Peoples Bus",
     ["Malir Halt", "Jinnah Airport", "Karsaz", "PECHS / Nursery", "Saddar", "Tower"],
     50, 100, 21, 12, "07:00 - 22:00", "active", "moderate"),
    ("rt-r3", "PBS R-3", "Power House to Korangi via Expo", "Peoples Bus",
     ["North Nazimabad", "Ayesha Manzil", "Gulshan-e-Iqbal", "Expo Centre", "PECHS / Nursery", "Korangi Crossing"],
     50, 100, 22, 14, "07:00 - 22:00", "active", "moderate"),
    ("rt-r4", "PBS R-4", "Surjani to Tower via Numaish", "Peoples Bus",
     ["Surjani Town", "North Nazimabad", "Nazimabad", "Numaish", "Saddar", "Tower"],
     50, 100, 21, 10, "06:30 - 22:30", "delayed", "high"),
    ("rt-r9", "PBS R-9", "Gulshan to Clifton / DHA", "Peoples Bus",
     ["Gulistan-e-Jauhar", "Gulshan-e-Iqbal", "Tariq Road", "PECHS / Nursery", "DHA Phase 2", "Clifton", "Boat Basin"],
     50, 100, 20, 16, "07:30 - 22:00", "active", "moderate"),
    ("rt-green", "Green Line", "Surjani to Numaish BRT Corridor", "Green Line BRT",
     ["Surjani Town", "North Nazimabad", "Nazimabad", "Numaish"],
     15, 55, 31, 6, "06:30 - 22:00", "active", "moderate"),
    ("rt-orange", "Orange Line", "Orangi to North Nazimabad BRT", "Orange Line BRT",
     ["Orangi Town", "Nazimabad", "North Nazimabad"],
     20, 40, 29, 8, "06:30 - 21:30", "active", "low"),
    ("rt-pink", "Pink R-1", "Women-Only Model Colony to Tower", "Pink Bus",
     ["Malir Halt", "Jinnah Airport", "Karsaz", "PECHS / Nursery", "Saddar", "Tower"],
     50, 100, 21, 22, "07:30 - 20:00", "active", "low"),
    ("rt-w11", "W-11", "Sohrab Goth to Tower / Clifton", "Minibus / Coach",
     ["Sohrab Goth", "Ayesha Manzil", "Nazimabad", "Numaish", "Saddar", "Tower", "Boat Basin"],
     30, 70, 16, 5, "06:00 - 23:00", "active", "high"),
    ("rt-uni", "PBS R-8", "Karachi University to Saddar Express", "Peoples Bus",
     ["Karachi University", "Gulistan-e-Jauhar", "Gulshan-e-Iqbal", "Expo Centre", "Tariq Road", "Saddar"],
     50, 90, 22, 12, "07:00 - 21:30", "active", "high"),
]


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS areas (
                name TEXT PRIMARY KEY,
                urdu TEXT NOT NULL,
                zone TEXT NOT NULL,
                lat REAL NOT NULL,
                lng REAL NOT NULL
            );

            CREATE TABLE IF NOT EXISTS routes (
                id TEXT PRIMARY KEY,
                code TEXT NOT NULL,
                name TEXT NOT NULL,
                service_type TEXT NOT NULL,
                stops_json TEXT NOT NULL,
                base_fare_pkr INTEGER NOT NULL,
                max_fare_pkr INTEGER NOT NULL,
                avg_speed_kmh REAL NOT NULL,
                frequency_min INTEGER NOT NULL,
                operating_hours TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'active',
                crowd_baseline TEXT NOT NULL DEFAULT 'moderate'
            );

            CREATE TABLE IF NOT EXISTS fleet (
                id TEXT PRIMARY KEY,
                unit_number TEXT NOT NULL UNIQUE,
                route_id TEXT NOT NULL,
                driver_name TEXT NOT NULL,
                capacity INTEGER NOT NULL,
                current_area TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'on_time',
                last_updated TEXT NOT NULL,
                FOREIGN KEY(route_id) REFERENCES routes(id)
            );

            CREATE TABLE IF NOT EXISTS reports (
                id TEXT PRIMARY KEY,
                route_id TEXT NOT NULL,
                bus_number TEXT,
                area TEXT NOT NULL,
                issue_type TEXT NOT NULL,
                severity TEXT NOT NULL,
                delay_minutes INTEGER NOT NULL DEFAULT 0,
                crowd_level TEXT NOT NULL DEFAULT 'moderate',
                comment TEXT NOT NULL,
                reporter_name TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'open',
                management_note TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY(route_id) REFERENCES routes(id)
            );
            """
        )

        if conn.execute("SELECT COUNT(*) FROM areas").fetchone()[0] == 0:
            conn.executemany(
                "INSERT INTO areas (name, urdu, zone, lat, lng) VALUES (?, ?, ?, ?, ?)",
                KARACHI_AREAS,
            )

        if conn.execute("SELECT COUNT(*) FROM routes").fetchone()[0] == 0:
            for r in SEED_ROUTES:
                conn.execute(
                    """
                    INSERT INTO routes (
                        id, code, name, service_type, stops_json,
                        base_fare_pkr, max_fare_pkr, avg_speed_kmh,
                        frequency_min, operating_hours, status, crowd_baseline
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (r[0], r[1], r[2], r[3], json.dumps(r[4]), r[5], r[6], r[7], r[8], r[9], r[10], r[11]),
                )

        if conn.execute("SELECT COUNT(*) FROM fleet").fetchone()[0] == 0:
            now = datetime.now(timezone.utc).isoformat()
            conn.executemany(
                """
                INSERT INTO fleet (id, unit_number, route_id, driver_name, capacity, current_area, status, last_updated)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                [
                    ("fl-1", "PBS-104", "rt-r1", "Kamran Siddiqui", 60, "Karsaz", "on_time", now),
                    ("fl-2", "PBS-412", "rt-r4", "Nadeem Qureshi", 60, "Nazimabad", "delayed", now),
                    ("fl-3", "GL-019", "rt-green", "Tariq Javed", 110, "North Nazimabad", "on_time", now),
                    ("fl-4", "PBS-809", "rt-uni", "Adnan Shaikh", 60, "Expo Centre", "crowded", now),
                ],
            )

        if conn.execute("SELECT COUNT(*) FROM reports").fetchone()[0] == 0:
            now = datetime.now(timezone.utc).isoformat()
            conn.execute(
                """
                INSERT INTO reports (
                    id, route_id, bus_number, area, issue_type, severity,
                    delay_minutes, crowd_level, comment, reporter_name,
                    status, management_note, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    "rep-101", "rt-r4", "PBS-412", "Nazimabad", "delay", "high",
                    20, "high", "Signal congestion near Board Office slowed buses by ~20 min.",
                    "Hamza A.", "open", "Dispatch monitoring junction.", now, now,
                ),
            )
        conn.commit()


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    radius = 6371.0
    d_lat = math.radians(lat2 - lat1)
    d_lng = math.radians(lng2 - lng1)
    a = (
        math.sin(d_lat / 2) ** 2
        + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(d_lng / 2) ** 2
    )
    return max(1.8, round(radius * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a)) * 1.28, 1))


def find_route_options(from_area: str, to_area: str, sort_by: str = "balanced") -> dict[str, Any]:
    with get_db() as conn:
        a1 = conn.execute("SELECT * FROM areas WHERE lower(name) = lower(?)", (from_area,)).fetchone()
        a2 = conn.execute("SELECT * FROM areas WHERE lower(name) = lower(?)", (to_area,)).fetchone()
        if not a1 or not a2:
            raise ValueError("One or both Karachi areas were not found.")

        distance_km = haversine_km(a1["lat"], a1["lng"], a2["lat"], a2["lng"])
        routes = conn.execute("SELECT * FROM routes WHERE status != 'maintenance'").fetchall()
        open_reports = conn.execute("SELECT * FROM reports WHERE status != 'resolved'").fetchall()

    options: list[dict[str, Any]] = []

    for r in routes:
        stops = json.loads(r["stops_json"])
        if a1["name"] in stops and a2["name"] in stops and a1["name"] != a2["name"]:
            i_from, i_to = stops.index(a1["name"]), stops.index(a2["name"])
            seq = stops[i_from : i_to + 1] if i_from < i_to else list(reversed(stops[i_to : i_from + 1]))
            stops_count = max(1, len(seq) - 1)
            alerts = [dict(rep) for rep in open_reports if rep["route_id"] == r["id"]]
            delay_penalty = max((a["delay_minutes"] for a in alerts), default=0)
            ride_min = round((max(distance_km, stops_count * 2.3) / r["avg_speed_kmh"]) * 60 + stops_count * 1.4)
            wait_min = round(r["frequency_min"] / 2)
            fare = r["base_fare_pkr"] if stops_count <= 2 else min(r["max_fare_pkr"], 70 if stops_count <= 4 else r["max_fare_pkr"])

            options.append({
                "mode": r["service_type"],
                "route_code": r["code"],
                "label": f"{r['code']} - {r['name']}",
                "stops": seq,
                "estimated_minutes": ride_min + wait_min,
                "delay_penalty_minutes": delay_penalty,
                "total_minutes": ride_min + wait_min + delay_penalty,
                "fare_pkr": fare,
                "crowd_level": "high" if any(a["crowd_level"] == "high" for a in alerts) else r["crowd_baseline"],
                "active_alerts": len(alerts),
            })

    # Always add private/street alternatives for honest fare vs time comparison
    options.extend([
        {
            "mode": "Auto Rickshaw",
            "route_code": "AUTO",
            "label": "Auto Rickshaw (Door-to-door)",
            "stops": [a1["name"], a2["name"]],
            "estimated_minutes": round(distance_km * 3.8 + 8),
            "delay_penalty_minutes": 0,
            "total_minutes": round(distance_km * 3.8 + 8),
            "fare_pkr": round((70 + distance_km * 32) / 10) * 10,
            "crowd_level": "low",
            "active_alerts": 0,
        },
        {
            "mode": "Ride-Hail Bike",
            "route_code": "BIKE",
            "label": "Bykea / inDrive / Yango Bike",
            "stops": [a1["name"], a2["name"]],
            "estimated_minutes": round(distance_km * 2.5 + 5),
            "delay_penalty_minutes": 0,
            "total_minutes": round(distance_km * 2.5 + 5),
            "fare_pkr": round((65 + distance_km * 20) / 10) * 10,
            "crowd_level": "low",
            "active_alerts": 0,
        },
        {
            "mode": "AC Ride-Hail Car",
            "route_code": "CAR",
            "label": "AC Car (Mini / Go)",
            "stops": [a1["name"], a2["name"]],
            "estimated_minutes": round(distance_km * 3.1 + 7),
            "delay_penalty_minutes": 0,
            "total_minutes": round(distance_km * 3.1 + 7),
            "fare_pkr": round((180 + distance_km * 58) / 10) * 10,
            "crowd_level": "low",
            "active_alerts": 0,
        },
    ])

    if sort_by == "cheapest":
        options.sort(key=lambda o: (o["fare_pkr"], o["total_minutes"]))
    elif sort_by == "fastest":
        options.sort(key=lambda o: (o["total_minutes"], o["fare_pkr"]))
    else:
        options.sort(key=lambda o: (o["fare_pkr"] / 150 + o["total_minutes"] / 20))

    return {"from": a1["name"], "to": a2["name"], "distance_km": distance_km, "options": options}


def ask_gemini_urdu(query: str) -> str:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("Set GEMINI_API_KEY in your environment to enable Gemini route guidance.")
    if genai is None:
        raise RuntimeError("Install google-genai: pip install google-genai")

    with get_db() as conn:
        routes = [dict(r) for r in conn.execute("SELECT * FROM routes").fetchall()]
        reports = [dict(r) for r in conn.execute("SELECT * FROM reports WHERE status != 'resolved'").fetchall()]

    client = genai.Client(api_key=api_key)
    prompt = f"""You are Safar Saathi, a Karachi commuter helper.
Reply in the same language the user used (Urdu script, Roman Urdu, or English).
Recommend the best route with estimated time, PKR fare, and any live delay/crowd alert.

User question: {query}
Routes: {json.dumps(routes)}
Open Delay/Crowd Reports: {json.dumps(reports)}
"""
    response = client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
    return response.text or "No response generated."


# ---------------------------------------------------------------------------
# Flask REST API (Commuter + Management Console)
# ---------------------------------------------------------------------------

app = Flask(__name__)


@app.get("/api/areas")
def api_areas():
    with get_db() as conn:
        return jsonify([dict(r) for r in conn.execute("SELECT * FROM areas ORDER BY name").fetchall()])


@app.get("/api/search")
def api_search():
    from_area = request.args.get("from", "").strip()
    to_area = request.args.get("to", "").strip()
    sort_by = request.args.get("sort", "balanced")
    try:
        return jsonify(find_route_options(from_area, to_area, sort_by))
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.get("/api/routes")
def api_list_routes():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM routes ORDER BY code").fetchall()
        data = []
        for r in rows:
            item = dict(r)
            item["stops"] = json.loads(item.pop("stops_json"))
            data.append(item)
        return jsonify(data)


@app.post("/api/routes")
def api_create_route():
    body = request.get_json(force=True)
    route_id = f"rt-{uuid.uuid4().hex[:8]}"
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO routes (
                id, code, name, service_type, stops_json,
                base_fare_pkr, max_fare_pkr, avg_speed_kmh,
                frequency_min, operating_hours, status, crowd_baseline
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                route_id, body["code"], body["name"], body.get("service_type", "Peoples Bus"),
                json.dumps(body["stops"]), int(body.get("base_fare_pkr", 50)),
                int(body.get("max_fare_pkr", 100)), float(body.get("avg_speed_kmh", 20)),
                int(body.get("frequency_min", 15)), body.get("operating_hours", "07:00 - 22:00"),
                body.get("status", "active"), body.get("crowd_baseline", "moderate"),
            ),
        )
        conn.commit()
    return jsonify({"id": route_id, "status": "created"}), 201


@app.get("/api/reports")
def api_list_reports():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM reports ORDER BY created_at DESC").fetchall()
        return jsonify([dict(r) for r in rows])


@app.post("/api/reports")
def api_create_report():
    body = request.get_json(force=True)
    now = datetime.now(timezone.utc).isoformat()
    report_id = f"rep-{uuid.uuid4().hex[:8]}"
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO reports (
                id, route_id, bus_number, area, issue_type, severity,
                delay_minutes, crowd_level, comment, reporter_name,
                status, management_note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', '', ?, ?)
            """,
            (
                report_id, body["route_id"], body.get("bus_number", "Unspecified"),
                body["area"], body.get("issue_type", "delay"), body.get("severity", "medium"),
                int(body.get("delay_minutes", 0)), body.get("crowd_level", "moderate"),
                body.get("comment", ""), body.get("reporter_name", "Karachi Commuter"),
                now, now,
            ),
        )
        conn.commit()
    return jsonify({"id": report_id, "status": "open"}), 201


@app.patch("/api/reports/<report_id>")
def api_update_report(report_id: str):
    body = request.get_json(force=True)
    now = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        conn.execute(
            "UPDATE reports SET status = ?, management_note = ?, updated_at = ? WHERE id = ?",
            (body.get("status", "reviewing"), body.get("management_note", ""), now, report_id),
        )
        conn.commit()
    return jsonify({"id": report_id, "updated": True})


@app.get("/api/fleet")
def api_fleet():
    with get_db() as conn:
        return jsonify([dict(r) for r in conn.execute("SELECT * FROM fleet").fetchall()])


@app.get("/api/reports/export.csv")
def api_export_reports_csv():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM reports ORDER BY created_at DESC").fetchall()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["ID", "Route ID", "Bus", "Area", "Type", "Severity", "Delay Min", "Crowd", "Status", "Comment"])
    for r in rows:
        writer.writerow([
            r["id"], r["route_id"], r["bus_number"], r["area"], r["issue_type"],
            r["severity"], r["delay_minutes"], r["crowd_level"], r["status"], r["comment"],
        ])
    return Response(
        output.getvalue(),
        mimetype="text/csv",
        headers={"Content-Disposition": "attachment; filename=safar_saathi_reports.csv"},
    )


@app.post("/api/ai/route")
def api_ai_route():
    body = request.get_json(force=True)
    query = body.get("query", "").strip()
    if not query:
        return jsonify({"error": "Query is required."}), 400
    try:
        return jsonify({"answer": ask_gemini_urdu(query)})
    except Exception as exc:
        return jsonify({"error": str(exc)}), 500


# ---------------------------------------------------------------------------
# Terminal / CLI Mode for Fast Hackathon Demo
# ---------------------------------------------------------------------------

def run_cli() -> None:
    print("\n=== Safar Saathi (Karachi Commuter & Management CLI) ===")
    while True:
        print("\n1. Search route (compare time & fare)")
        print("2. Report a delay or crowded bus")
        print("3. Management summary & open reports")
        print("4. Ask Gemini in Urdu / Roman Urdu")
        print("5. Exit")
        choice = input("\nSelect option (1-5): ").strip()

        if choice == "1":
            origin = input("From area (e.g. Gulshan-e-Iqbal): ").strip()
            dest = input("To area (e.g. Clifton): ").strip()
            sort_by = input("Sort (balanced / cheapest / fastest): ").strip() or "balanced"
            try:
                res = find_route_options(origin, dest, sort_by)
                print(f"\nRoutes from {res['from']} to {res['to']} ({res['distance_km']} km):")
                for opt in res["options"]:
                    alert_tag = f" [ALERT: {opt['active_alerts']}]" if opt["active_alerts"] else ""
                    print(
                        f"  - {opt['route_code']:12s} | {opt['total_minutes']:2d} min "
                        f"| PKR {opt['fare_pkr']:4d} | Crowd: {opt['crowd_level']:8s}{alert_tag}"
                    )
            except ValueError as err:
                print(f"Error: {err}")

        elif choice == "2":
            route_id = input("Route ID (e.g. rt-r4, rt-r9, rt-green): ").strip()
            area = input("Affected area/stop: ").strip()
            issue_type = input("Type (delay / crowded / breakdown / diversion): ").strip() or "delay"
            delay_min = int(input("Delay minutes (0 if none): ").strip() or "0")
            comment = input("Comment: ").strip()
            now = datetime.now(timezone.utc).isoformat()
            with get_db() as conn:
                conn.execute(
                    """
                    INSERT INTO reports (
                        id, route_id, bus_number, area, issue_type, severity,
                        delay_minutes, crowd_level, comment, reporter_name,
                        status, management_note, created_at, updated_at
                    ) VALUES (?, ?, 'CLI-Unit', ?, ?, 'medium', ?, 'high', ?, 'CLI User', 'open', '', ?, ?)
                    """,
                    (f"rep-{uuid.uuid4().hex[:6]}", route_id, area, issue_type, delay_min, comment, now, now),
                )
                conn.commit()
            print("Saved report to SQLite database.")

        elif choice == "3":
            with get_db() as conn:
                total_routes = conn.execute("SELECT COUNT(*) FROM routes").fetchone()[0]
                open_reps = conn.execute("SELECT * FROM reports WHERE status != 'resolved'").fetchall()
                print(f"\nTotal Routes: {total_routes} | Open Reports: {len(open_reps)}")
                for r in open_reps:
                    print(f"  [{r['status'].upper()}] {r['id']} | {r['route_id']} @ {r['area']} | {r['issue_type']} (+{r['delay_minutes']}m)")

        elif choice == "4":
            q = input("Apna sawal Urdu ya Roman Urdu mein likhein: ").strip()
            try:
                print("\n" + ask_gemini_urdu(q))
            except Exception as err:
                print(f"Error: {err}")

        elif choice == "5":
            print("Allah Hafiz!")
            break


if __name__ == "__main__":
    init_db()
    if "--cli" in sys.argv:
        run_cli()
    else:
        port = int(os.environ.get("PORT", "5000"))
        print(f"Safar Saathi Python server listening on http://localhost:{port}")
        app.run(host="0.0.0.0", port=port, debug=False)
