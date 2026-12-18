import httpx

MAP_TOOL_URL = "http://127.0.0.1:5001/api/ingest/push"
API_KEY = "dev-secret-key-123"

def sync_to_blood_map():
    payload = {
        "source_name": "main_healthcare_app",
        "hospitals": [
            {
                "id": "HOSP-401",
                "name": "Apex Trauma & Blood Center",
                "address": "Khadakpada Circle, Kalyan",
                "lat": 19.2530,
                "lon": 73.1338,
                "contact": "+91-9820099001",
                "blood_stock": {
                    "a_pos": 10, "a_neg": 2,
                    "b_pos": 14, "b_neg": 1,
                    "o_pos": 20, "o_neg": 6,
                    "ab_pos": 5, "ab_neg": 1
                }
            }
        ],
        "active_camps": [
            {
                "id": "CAMP-902",
                "camp_name": "Khadakpada Tech Youth Blood Drive",
                "organizer": "Student Welfare Council",
                "address": "Khadakpada, Kalyan West",
                "lat": 19.2545,
                "lon": 73.1350,
                "camp_date": "2026-12-19",
                "timings": "10:00 AM - 04:00 PM",
                "is_active": 1
            }
        ]
    }

    res = httpx.post(
        MAP_TOOL_URL,
        json=payload,
        headers={"X-API-Key": API_KEY},
        timeout=5.0
    )
    print(res.status_code, res.json())

if __name__ == "__main__":
    sync_to_blood_map()