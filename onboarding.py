"""
Progressive onboarding for the Health Digital Twin.
Runs as a state machine stored in patients.twin_stage.

twin_stage values:
  -1 = never started twin
   0 = just triggered /twin, asking Q1 (age + sex)
   1 = Q1 answered, asking Q2 (height + weight)
   2 = Q2 answered, asking Q3 (city)
   3 = Q3 answered, asking Q4 (family history)
   4 = Q4 answered, asking Q5 (sleep + diet)
   5 = Q5 answered, asking Q6 (exercise + smoking)
   6 = Q6 answered, asking Q7 (stress + occupation)
   99 = onboarding complete, twin is active
"""

import json
from openai import OpenAI
from dotenv import load_dotenv
import os

load_dotenv()
client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))

from prompts import ONBOARDING_PARSE_SYSTEM

QUESTIONS = {
    0: (
        "👋 Welcome to your *Health Twin*!\n\n"
        "I'll ask you 7 quick questions to build your personal health profile. "
        "The more you share, the better I understand your body.\n\n"
        "*Question 1 of 7*\nWhat is your age and biological sex?\n"
        "_Example: 28, female — or — 45, male_"
    ),
    1: (
        "*Question 2 of 7*\n"
        "What is your height and weight?\n"
        "_Example: 165 cm, 58 kg_"
    ),
    2: (
        "*Question 3 of 7*\n"
        "Which city do you currently live in?"
    ),
    3: (
        "*Question 4 of 7*\n"
        "Any family history of major conditions?\n"
        "_Example: Father — diabetes, Mother — hypertension_\n"
        "_Or type: None_"
    ),
    4: (
        "*Question 5 of 7*\n"
        "How many hours do you sleep on average? And what is your diet type?\n"
        "_Example: 6 hours, vegetarian — or — 7 hours, non-veg_"
    ),
    5: (
        "*Question 6 of 7*\n"
        "How often do you exercise? And do you smoke or use tobacco?\n"
        "_Example: 3-4 times a week, no smoking — or — rarely, yes I smoke_"
    ),
    6: (
        "*Question 7 of 7*\n"
        "What is your stress level from 1 to 10? And what kind of work do you do?\n"
        "_Example: 7, office desk job — or — 4, teacher_"
    ),
}

PARSE_CONTEXT = {
    0: "age and sex",
    1: "height and weight",
    2: "city",
    3: "family history",
    4: "sleep hours and diet type",
    5: "exercise frequency and smoking status",
    6: "stress level and occupation type",
}


def parse_onboarding_answer(answer: str, stage: int) -> dict:
    """Use GPT to extract structured data from the user's natural language answer."""
    context = PARSE_CONTEXT.get(stage, "health information")
    try:
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            max_tokens=200,
            messages=[
                {"role": "system", "content": ONBOARDING_PARSE_SYSTEM},
                {"role": "user", "content": f"Question was about: {context}\nUser answered: {answer}"},
            ],
        )
        raw = response.choices[0].message.content.strip()
        raw = raw.replace("```json", "").replace("```", "").strip()
        return json.loads(raw)
    except Exception as e:
        print(f"[ONBOARDING PARSE ERROR] stage={stage} error={e}")
        return {}


def handle_onboarding(phone: str, message: str, patient: dict) -> tuple[str, bool]:
    """
    Process one onboarding step.
    Returns (reply_text, is_complete).
    Saves parsed data to health_profile automatically.
    """
    from memory import update_patient, upsert_health_profile

    stage = patient.get("twin_stage", -1)

    # User just sent /twin — start or resume
    if stage == -1 or message.strip().lower() == "/twin":
        update_patient(phone, twin_stage=0)
        return QUESTIONS[0], False

    # Stage 99 means complete — caller should use twin chat instead
    if stage == 99:
        return "", True

    # Parse the answer for the current stage
    parsed = parse_onboarding_answer(message, stage)
    if parsed:
        upsert_health_profile(phone, parsed)

    next_stage = stage + 1

    if next_stage <= 6:
        update_patient(phone, twin_stage=next_stage)
        return QUESTIONS[next_stage], False
    else:
        # All questions answered
        update_patient(phone, twin_stage=99)
        completion_msg = (
            "✅ *Your Health Twin is ready!*\n\n"
            "I now have your personal health profile. You can ask me anything about your body — "
            "how foods affect you, what your symptoms might mean, what your lab results say about you.\n\n"
            "Try asking:\n"
            "• _Why do I feel tired all the time?_\n"
            "• _Is my blood sugar level concerning?_\n"
            "• _How does stress affect my body?_\n\n"
            "Just type /twin followed by your question anytime. 🩺"
        )
        return completion_msg, True


def is_in_onboarding(patient: dict) -> bool:
    stage = patient.get("twin_stage", -1)
    return 0 <= stage <= 6
