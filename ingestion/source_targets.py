from __future__ import annotations

from dataclasses import dataclass

from .common import CONNECTOR_KIND_PLATFORM, CONNECTOR_KIND_VENUE


SOURCE_STATUS_PLANNED = "planned"
SOURCE_STATUS_ACTIVE = "active"
SOURCE_STATUS_DEGRADED = "degraded"
SOURCE_STATUS_DISABLED = "disabled"


@dataclass(frozen=True)
class SourceTarget:
    key: str
    label: str
    kind: str
    city: str
    province: str
    source_key: str
    rollout_stage: str
    status: str = SOURCE_STATUS_PLANNED
    priority: int = 100


SOURCE_TARGETS: tuple[SourceTarget, ...] = (
    SourceTarget(
        key="ncpa_official",
        label="国家大剧院官网",
        kind=CONNECTOR_KIND_VENUE,
        city="北京",
        province="北京市",
        source_key="ncpa",
        rollout_stage="phase_0_baseline",
        status=SOURCE_STATUS_ACTIVE,
        priority=10,
    ),
    SourceTarget(
        key="bjry_official",
        label="北京人艺官网",
        kind=CONNECTOR_KIND_VENUE,
        city="北京",
        province="北京市",
        source_key="bjry",
        rollout_stage="phase_0_baseline",
        status=SOURCE_STATUS_ACTIVE,
        priority=20,
    ),
    SourceTarget(
        key="tqpac_official",
        label="天桥艺术中心官网",
        kind=CONNECTOR_KIND_VENUE,
        city="北京",
        province="北京市",
        source_key="tqpac",
        rollout_stage="phase_0_baseline",
        status=SOURCE_STATUS_ACTIVE,
        priority=30,
    ),
    SourceTarget(
        key="damai_platform",
        label="大麦平台",
        kind=CONNECTOR_KIND_PLATFORM,
        city="全国",
        province="全国",
        source_key="damai",
        rollout_stage="phase_1_national_skeleton",
        status=SOURCE_STATUS_PLANNED,
        priority=40,
    ),
    SourceTarget(
        key="maoyan_platform",
        label="猫眼平台",
        kind=CONNECTOR_KIND_PLATFORM,
        city="全国",
        province="全国",
        source_key="maoyan",
        rollout_stage="phase_1_national_skeleton",
        status=SOURCE_STATUS_PLANNED,
        priority=50,
    ),
    SourceTarget(
        key="shanghai_grand_theatre_official",
        label="上海大剧院官网",
        kind=CONNECTOR_KIND_VENUE,
        city="上海",
        province="上海市",
        source_key="shanghai_grand_theatre",
        rollout_stage="phase_1_official_depth",
        status=SOURCE_STATUS_PLANNED,
        priority=60,
    ),
    SourceTarget(
        key="guangzhou_opera_house_official",
        label="广州大剧院官网",
        kind=CONNECTOR_KIND_VENUE,
        city="广州",
        province="广东省",
        source_key="guangzhou_opera_house",
        rollout_stage="phase_1_official_depth",
        status=SOURCE_STATUS_PLANNED,
        priority=70,
    ),
    SourceTarget(
        key="shenzhen_poly_theatre_official",
        label="深圳保利剧院官网",
        kind=CONNECTOR_KIND_VENUE,
        city="深圳",
        province="广东省",
        source_key="shenzhen_poly_theatre",
        rollout_stage="phase_1_official_depth",
        status=SOURCE_STATUS_PLANNED,
        priority=80,
    ),
)
