"""Live end-to-end smoke test against a running FastAPI backend using real Groq + local MiniLM embeddings."""

import os
import sys
from typing import Any

import httpx
from rich.console import Console
from rich.panel import Panel
from rich.table import Table

BASE_URL = os.getenv("API_BASE_URL", "http://127.0.0.1:8000")

SAMPLE_LESSON = """
# Backpropagation and Gradient Descent in Neural Networks

Training a deep neural network is formulated as an empirical risk minimization problem. Given a
dataset of input-target pairs, the forward pass propagates activations layer by layer through linear
transformations and nonlinear activation functions to produce a prediction. A scalar loss function—such
as Mean Squared Error (MSE) for regression or Cross-Entropy Loss for classification—measures the
discrepancy between the network's prediction and the ground-truth target. Our objective is to find
weights and biases that minimize this loss across the training distribution.

## Gradient Descent and Learning Rate Dynamics

Gradient descent is a first-order iterative optimization algorithm that updates network parameters in
the direction opposite to the gradient of the loss function with respect to the parameters:
theta_{t+1} = theta_t - eta * grad_theta L(theta_t). Because the gradient points in the direction of
steepest local increase of the loss, stepping in the negative gradient direction decreases the loss
for a sufficiently small step size.

The hyperparameter eta is the learning rate, and choosing it carefully is critical for convergence.
If the learning rate is too small, parameter updates are tiny, causing excruciatingly slow convergence
and making the optimizer more likely to stall in flat regions or poor local minima. Conversely, if the
learning rate is too large, updates overshoot the valley of the loss landscape, causing the loss to
oscillate wildly or diverge to infinity rather than converging faster. In practice, Mini-Batch
Stochastic Gradient Descent (SGD) estimates the gradient on small random subsets (mini-batches) of
data rather than the entire dataset. Mini-batch updates drastically reduce compute cost per step and
introduce beneficial gradient noise that helps escape sharp local minima and saddle points, though
they exhibit higher variance than full-batch gradient descent.

## Backpropagation and the Multivariable Chain Rule

Computing gradients separately for millions of weights via finite differences would be computationally
intractable. Backpropagation solves this efficiently by applying the multivariable chain rule of
calculus backward from the scalar output loss to the earliest layers of the network.

Backpropagation operates in two coupled phases:
1. Forward Pass: Input features propagate from the input layer through hidden layers to the output
   layer. Crucially, intermediate pre-activations z^(l) = W^(l) a^(l-1) + b^(l) and activations
   a^(l) = sigma(z^(l)) at every layer are cached in memory because they are required to evaluate
   local partial derivatives during the backward pass.
2. Backward Pass: Starting at the output layer, we compute the error sensitivity delta^(L) = dL / dz^(L).
   Using the chain rule, each hidden layer's error signal is computed recursively from the layer
   ahead of it: delta^(l) = ((W^(l+1))^T delta^(l+1)) * sigma'(z^(l)). Once delta^(l) is known, the
   weight gradient is the outer product dL / dW^(l) = delta^(l) (a^(l-1))^T, and the bias gradient is
   dL / db^(l) = delta^(l). Thus, error signals flow strictly backward from output to input—never
   forward from input to output.

## Vanishing and Exploding Gradients

Because backpropagation multiplies local Jacobians and activation derivatives across layers, deep
networks are vulnerable to unstable gradient magnitudes. Saturating activation functions such as the
logistic sigmoid have a maximum derivative of 0.25; multiplying many values smaller than 1 causes
gradients in early layers to shrink exponentially toward zero—a phenomenon called the vanishing
gradient problem, which prevents early feature extractors from learning. Conversely, if weight
matrices have singular values greater than 1, repeated multiplication can cause exploding gradients,
which is mitigated via gradient clipping and careful initialization (such as He or Xavier
initialization). Modern architectures replace sigmoid in hidden layers with Rectified Linear Units
(ReLU), whose derivative is 1 for positive pre-activations, preserving gradient flow across deep
pathways alongside residual skip connections and layer normalization.
""".strip()


def _build_simulated_answers(questions: list[dict[str, Any]]) -> list[tuple[str, str]]:
    """Construct (1) strong answer, (2) partial answer, and (3) classic conceptual misconception."""
    q1, q2, q3 = questions[0], questions[1], questions[2]

    strong_answer = (
        f"{q1['reference_answer']} Specifically, this relies on {', '.join(q1['key_concepts'])} "
        "so that parameter updates accurately reduce the empirical loss across layers."
    )

    first_concept = q2["key_concepts"][0] if q2.get("key_concepts") else q2["topic"]
    partial_answer = (
        f"It relates to {first_concept} when training a neural network to lower the loss, "
        "where weights get adjusted a bit at each step, though I am not sure about the exact "
        "mathematical formulation or the remaining mechanisms involved."
    )

    misconception_answer = (
        f"Regarding {q3['topic']}, setting a very large learning rate always guarantees faster "
        "convergence straight to the global minimum without any risk of overshooting or diverging, "
        "and backpropagation computes weight updates forward from the input layer to the output "
        "layer by adding activations rather than applying the chain rule backward from the loss."
    )

    return [
        ("1. Strong Accurate", strong_answer),
        ("2. Partial (Missing Ideas)", partial_answer),
        ("3. Conceptual Misconception", misconception_answer),
    ]


def main() -> int:
    console = Console()
    console.print(
        Panel.fit(
            f"[bold cyan]AI Personalized Learning & Assessment — Live Backend Smoke Test[/bold cyan]\n"
            f"Target Server: [underline]{BASE_URL}[/underline]",
            border_style="cyan",
        )
    )

    with httpx.Client(base_url=BASE_URL, timeout=120.0) as client:
        # 0. Check server health
        try:
            r_health = client.get("/health")
            r_health.raise_for_status()
        except Exception as exc:
            console.print(
                f"[bold red]Cannot reach FastAPI server at {BASE_URL}.[/bold red]\n"
                f"Start it first with: [yellow].venv/bin/uvicorn backend.main:app --port 8000[/yellow]\n"
                f"Error: {exc}"
            )
            return 1

        # a) Ingest ~600-word sample lesson
        console.print("\n[bold]1) Ingesting sample lesson ('Backpropagation and Gradient Descent')...[/bold]")
        r_ingest = client.post(
            "/api/ingest",
            data={
                "title": "backprop_and_gradient_descent.md",
                "raw_text": SAMPLE_LESSON,
            },
        )
        if r_ingest.status_code != 200:
            console.print(f"[bold red]Ingest failed ({r_ingest.status_code}):[/bold red] {r_ingest.text}")
            return 1
        ingest_data = r_ingest.json()
        doc_id = ingest_data["document_id"]
        console.print(
            f"   -> Document ID: [green]{doc_id}[/green] | Chunks: [green]{ingest_data['chunk_count']}[/green] "
            f"| Auto-tagged Topics: [cyan]{', '.join(ingest_data['topics'])}[/cyan]"
        )

        # b) Create student "Aarav"
        console.print("\n[bold]2) Creating student 'Aarav'...[/bold]")
        r_student = client.post("/api/students", json={"name": "Aarav"})
        r_student.raise_for_status()
        student = r_student.json()
        student_id = student["id"]
        console.print(f"   -> Created Student ID: [green]{student_id}[/green] ({student['name']})")

        # c) Generate 3 diagnostic questions
        console.print("\n[bold]3) Generating 3 diagnostic questions...[/bold]")
        r_diag = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "num_questions": 3,
                "mode": "diagnostic",
            },
        )
        r_diag.raise_for_status()
        diag_questions = r_diag.json()["questions"]
        for idx, q in enumerate(diag_questions, start=1):
            console.print(
                f"   [cyan]Q{idx} (#{q['question_id']})[/cyan] [{q['topic']} | {q['bloom_level']}]: "
                f"{q['question_text']}"
            )

        # d) Submit 3 simulated answers
        console.print("\n[bold]4) Evaluating 3 simulated answers (Strong, Partial, Misconception)...[/bold]")
        simulated = _build_simulated_answers(diag_questions)
        eval_records: list[tuple[str, dict[str, Any], dict[str, Any]]] = []

        for (persona_label, ans_text), q in zip(simulated, diag_questions):
            r_eval = client.post(
                "/api/evaluate",
                json={
                    "student_id": student_id,
                    "question_id": q["question_id"],
                    "student_answer": ans_text,
                },
            )
            r_eval.raise_for_status()
            eval_records.append((persona_label, q, r_eval.json()))

        eval_table = Table(title="3-Stage NLP Evaluation & Mastery Progression", show_lines=True)
        eval_table.add_column("Answer Type", style="bold")
        eval_table.add_column("Topic")
        eval_table.add_column("Sim (Ref / Src)", justify="right")
        eval_table.add_column("Stage 2 Error Category")
        eval_table.add_column("Bloom")
        eval_table.add_column("Rubric (Acc/Comp/Clar)", justify="right")
        eval_table.add_column("Final Score", justify="right", style="bold")
        eval_table.add_column("Mastery (Before -> After)", justify="right")

        detected_misconception = None
        misconception_topic = None

        for persona_label, q, ev in eval_records:
            s1 = ev["stage1_similarity"]
            s2 = ev["stage2_classification"]
            s3 = ev["stage3_evaluation"]
            if s2.get("misconception_summary"):
                detected_misconception = s2["misconception_summary"]
                misconception_topic = ev["topic"]

            eval_table.add_row(
                persona_label,
                ev["topic"],
                f"{s1['answer_to_reference_sim']:.2f} / {s1['answer_to_source_sim']:.2f}",
                s2["error_category"],
                s2["detected_bloom_level"],
                f"{s3['conceptual_accuracy']:.0f}/{s3['completeness']:.0f}/{s3['reasoning_clarity']:.0f} "
                f"(avg {ev['rubric_avg']:.1f})",
                f"{ev['final_score']:.1f}",
                f"{ev['mastery_before']:.1f}% -> {ev['mastery_after']:.1f}%",
            )

        console.print(eval_table)

        last_ev = eval_records[-1][2]
        console.print(
            Panel(
                f"[bold yellow]Detected Misconception (Q3):[/bold yellow] "
                f"{last_ev['stage2_classification'].get('misconception_summary')}\n"
                f"[bold green]Socratic Hint:[/bold green] {last_ev['stage3_evaluation']['socratic_hint']}\n"
                f"[bold cyan]Grounded Explanation:[/bold cyan] {last_ev['stage3_evaluation']['targeted_explanation']}",
                title="Misconception & Grounded Socratic Feedback Inspection",
                border_style="yellow",
            )
        )

        # e) Generate adaptive follow-up questions targeting the misconception
        console.print("\n[bold]5) Generating adaptive follow-up questions...[/bold]")
        r_adapt = client.post(
            "/api/questions/generate",
            json={
                "student_id": student_id,
                "doc_id": doc_id,
                "topic": misconception_topic,
                "num_questions": 2,
                "mode": "adaptive",
            },
        )
        r_adapt.raise_for_status()
        adaptive_questions = r_adapt.json()["questions"]

        adapt_table = Table(title="Adaptive Follow-Up Questions (Personalized to Aarav)", show_lines=True)
        adapt_table.add_column("Q#", style="bold cyan")
        adapt_table.add_column("Topic")
        adapt_table.add_column("Bloom / Diff")
        adapt_table.add_column("Adaptive Question")
        adapt_table.add_column("Why This Question (Personalization Logic)", style="green")

        for idx, aq in enumerate(adaptive_questions, start=1):
            adapt_table.add_row(
                f"#{aq['question_id']} ({idx})",
                aq["topic"],
                f"{aq['bloom_level']} ({aq['difficulty']})",
                aq["question_text"],
                aq["why_this_question"],
            )

        console.print(adapt_table)

        # f) Fetch final student profile summary
        r_prof = client.get(f"/api/students/{student_id}/profile")
        r_prof.raise_for_status()
        profile = r_prof.json()

        gaps_str = (
            ", ".join(f"{g['topic']} ({g['mastery_score']:.1f}%)" for g in profile["knowledge_gaps"])
            or "None"
        )
        console.print(
            Panel.fit(
                f"[bold]Student:[/bold] {profile['name']} (ID {profile['student_id']})\n"
                f"[bold]Overall Readiness Score:[/bold] {profile['overall_readiness_score']:.1f}%\n"
                f"[bold]Knowledge Gaps (<70%):[/bold] {gaps_str}\n"
                f"[bold]Recorded Misconception Topics:[/bold] {len(profile['recurring_misconceptions'])} "
                f"| [bold]Targeted Topic in Adaptive Mode:[/bold] {misconception_topic or 'Weakest Topic'}",
                title="Final Student Mastery Profile",
                border_style="green",
            )
        )

    return 0


if __name__ == "__main__":
    sys.exit(main())
