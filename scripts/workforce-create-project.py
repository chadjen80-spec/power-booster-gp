"""Create (or update) the "Power Booster GP" project in the MCR Technology organization of MCR AI Workforce.
The project carries the game's brand and verified facts, so caption jobs describe the game (docs/WORKFORCE.md).
Prints the project id for WORKFORCE_PROJECT_ID. Safe to run again: it updates the existing project.

    uv --directory C:\\MCRAIWorkforce\\apps\\api run python -X utf8 C:\\PowerBooster\\scripts\\workforce-create-project.py

Needs Workforce with project-level business context (brand_guidelines.business_context)."""
import os
import sys

sys.path.insert(0, os.getcwd())

from sqlalchemy import select  # noqa: E402

from app.db import session_scope  # noqa: E402
from app.models import Organization, Project  # noqa: E402

ORG_NAME = "MCR Technology"
NAME = "Power Booster GP"
BRAND = {
    "product": "Power Booster GP",
    "company": "Power Booster GP",
    "audience": "ผู้เล่นเกมในไทย วัยรุ่นและวัยทำงานที่ชอบเกมแข่งความเร็วแบบอาร์เคด",
    "tone": "สนุก ตื่นเต้น เป็นกันเองแบบเกมเมอร์ กระชับ",
    "objective": "ชวนให้คนเข้ามาเล่นเกมและติดตามกิจกรรมในเกม",
    "call_to_action": "เข้ามาเล่นฟรีบนเว็บได้เลย",
    "business_context": "\n".join([
        "ข้อมูลที่ยืนยันแล้ว (Verified facts)",
        "- เกม: Power Booster GP",
        "- ประเภท: เกมแข่งเจ็ตเซิร์ฟแนวอาร์เคดบนสนามแข่งบนผิวน้ำ",
        "- เล่นฟรีบนเว็บเบราว์เซอร์ ไม่ต้องติดตั้ง",
        "- ตัวละครนักแข่ง: Nova, Blaze, Frost, Leaf, Ruby, Dusk, Sky, Sunny",
        "- มีโหมด Ranked และตารางอันดับ",
        "- มี Season Pass แต่ละซีซัน: แถวรางวัลฟรี และแถวพรีเมียม ราคา 149 บาท",
        "- แฮชแท็กหลัก: #PowerBoosterGP",
    ]),
}

with session_scope() as s:
    org = s.scalar(select(Organization).where(Organization.name == ORG_NAME))
    if org is None:
        sys.exit(f"organization {ORG_NAME!r} not found")
    p = s.scalar(select(Project).where(Project.organization_id == org.id, Project.name == NAME))
    if p is None:
        p = Project(organization_id=org.id, name=NAME, brand_guidelines=BRAND)
        s.add(p)
    else:
        p.brand_guidelines = BRAND
    s.flush()
    print(p.id)
