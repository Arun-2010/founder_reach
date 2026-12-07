from langgraph.graph import END, START, StateGraph

from ..schemas import Generated
from . import outreach_nodes as nodes
from .outreach_state import OutreachState

MAX_REPAIRS = 1


def after_validation(state: OutreachState):
    failures = [check for check in state["checks"] if not check.passed]
    if not failures:
        return "assess_quality"
    if state["repair_count"] < MAX_REPAIRS and all(check.repairable for check in failures):
        return "repair_draft"
    return "needs_attention"


builder = StateGraph(OutreachState)
for node in (nodes.prepare_context, nodes.select_evidence, nodes.compose_draft, nodes.insert_video,
             nodes.validate_draft, nodes.repair_draft, nodes.assess_quality, nodes.finalize, nodes.needs_attention):
    builder.add_node(node.__name__, node)
for source, target in [(START, "prepare_context"), ("prepare_context", "select_evidence"),
                       ("select_evidence", "compose_draft"), ("compose_draft", "insert_video"),
                       ("insert_video", "validate_draft"), ("repair_draft", "insert_video"),
                       ("assess_quality", "finalize"), ("finalize", END), ("needs_attention", END)]:
    builder.add_edge(source, target)
builder.add_conditional_edges("validate_draft", after_validation, ["assess_quality", "repair_draft", "needs_attention"])
outreach_graph = builder.compile()


def generate(candidate, founder, strategy, video):
    state = outreach_graph.invoke({
        "candidate": candidate, "founder": founder, "video": video, "template_type": strategy,
        "repair_count": 0, "checks": [], "warnings": [], "trace": [],
    }, config={"recursion_limit": 20})
    return Generated(
        subject=state["subject"], body=state["body"], outcome=state["outcome"], engine_used=state["engine_used"],
        template_type=state["template_type"], evidence=state["facts"], evidence_refs=state["evidence_refs"],
        checks=state["checks"], repair_count=state["repair_count"], warnings=state["warnings"], trace=state["trace"],
        quality_report=state.get("quality_report"), fallback_reason=state.get("fallback_reason"),
    )
