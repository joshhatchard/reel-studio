"""Script generation and revision prompts, plus reply validation. Stdlib only.

Everything you would tune lives here: the style, the rules, the wording of the task, and what counts
as a usable reply. serve.py imports build_generate_prompt, build_revise_prompt and parse_script_reply.

The style is distilled from the @student.core01 style spec (Reel Pipeline) and the approved
"Business major friend" script (video-pipeline/projects/bmf-elevenlabs/script.json). Jokes are not copied.
"""

from __future__ import annotations

import re

WPM_LOW, WPM_HIGH, WPM_ESTIMATE = 155, 190, 170
SECONDS_LOW, SECONDS_HIGH = 30, 40
MIN_LINES, MAX_LINES = 4, 30

STYLE = """\
Voice: a deadpan student founder. A uni student trying to build a startup between lectures, group
projects, flatmates, rent, part-time shifts and investors. Comedy reels, narrated over a low-poly 3D
cartoon where every line gets its own shot and caption card.

How it sounds:
- "You" situations or first person, present tense. Dry, flat delivery. Understatement beats exaggeration.
- Concrete details over generalities: real numbers, app names, exact objects, exact words people say.
  ("a logo, a Canva deck and a LinkedIn post", "eleven users, nine are his mum's friends")
- Other people speak in short quoted lines inside the narration, in double quotes, sounding like real
  texts or real talk. ("bro why isn't it done yet")
- Inner reactions and small petty actions land better than jokes that announce themselves.
  ("You type a reply, delete it, and then write something worse.")
- Swearing is allowed when it lands, sparingly, never in the hook.

Shape:
- Line 1 is the hook: one plain sentence that states the situation so a scroller gets it instantly.
  ("Your business major friend wants to start a business with you.")
- Then escalate: every line makes it a bit worse or more absurd than the last. One beat per line.
- A small turn near the end, then the button: a short, dry last line that lands the joke or reframes it,
  often sad-funny. ("That was the nicest thing anyone's said to you all year.")"""

RULES = f"""\
- {SECONDS_LOW} to {SECONDS_HIGH} seconds spoken at {WPM_LOW} to {WPM_HIGH} words per minute: about 85 to 120 words in total.
- 8 to 14 lines. One spoken line per line of text, each one short sentence or two, about 4 to 14 words.
- Short spoken sentences. Write how people talk, contractions are fine.
- No product plug and no call to action, unless the brief asks for one.
- No em dashes, no emoji, no hashtags, no stage directions, no speaker labels."""

REPLY_FORMAT = """\
Reply with only the script: plain text, one spoken line per line, nothing else. No title, no numbering,
no bullet points, no quotes around lines, no markdown, no blank lines, no commentary before or after."""


def build_generate_prompt(brief: str, title: str = "") -> str:
    parts = [
        "You write scripts for short vertical comedy reels.",
        "",
        "## Style",
        STYLE,
        "",
        "## Rules",
        RULES,
        "",
        "## Brief",
        (brief or title or "A funny situation from student founder life.").strip(),
        "",
        "## Task",
        "Write the script for this reel. Make it specific to the brief, not generic.",
        "",
        "## Reply format",
        REPLY_FORMAT,
    ]
    return "\n".join(parts)


def build_revise_prompt(script: str, instruction: str, brief: str = "") -> str:
    lines = [ln for ln in script.splitlines() if ln.strip()]
    numbered = "\n".join(f"{i}. {ln}" for i, ln in enumerate(lines, 1)) or "(empty)"
    parts = [
        "You edit scripts for short vertical comedy reels.",
        "",
        "## Style",
        STYLE,
        "",
        "## Rules",
        RULES,
        "",
    ]
    if brief.strip():
        parts += ["## Brief", brief.strip(), ""]
    parts += [
        "## Current script (numbered here for reference only)",
        numbered,
        "",
        "## Instruction",
        instruction.strip(),
        "",
        "## Task",
        "Apply the instruction and return the full revised script. Change only what the instruction needs.",
        "Every line you do not need to change must be copied back exactly, character for character, so the",
        "edit can be diffed. Line numbers in the instruction refer to the numbers above. The rules still apply",
        "unless the instruction clearly overrides one (for example a different length).",
        "",
        "## Reply format",
        REPLY_FORMAT,
        "Do not include the line numbers.",
    ]
    return "\n".join(parts)


class BadScript(ValueError):
    """The reply could not be turned into a usable script."""


_NUMBERING = re.compile(r"^\s*(?:(?:line\s*)?\d{1,2}\s*[.):\-]|[-*•])\s+", re.I)
_PREAMBLE = re.compile(r"^(?:here(?:'s| is)|sure|okay|ok|revised|updated|script)\b.*:$", re.I)
_DIRECTION = re.compile(r"^[\[(].*[\])]$")
_QUOTES = {'"': '"', "“": "”", "'": "'"}


def _wrapped(line: str) -> bool:
    return len(line) > 1 and line[0] in _QUOTES and line[-1] == _QUOTES[line[0]] and line.count(line[0]) == 2


def parse_script_reply(text: str) -> str:
    """Clean Claude's reply into one spoken line per line. Raises BadScript."""
    text = (text or "").strip()
    text = re.sub(r"^```[a-z]*\s*$", "", text, flags=re.M | re.I)
    out: list[str] = []
    for raw in text.splitlines():
        line = raw.strip().replace("**", "").replace("__", "")
        if not line or line.startswith("#") or _DIRECTION.match(line):
            continue
        if not out and _PREAMBLE.match(line):
            continue
        line = _NUMBERING.sub("", line).strip()
        line = re.sub(r"\s*[—]\s*", ", ", line).replace("–", "-")
        line = re.sub(r"\s+", " ", line).strip()
        if line:
            out.append(line)
    # A line that is entirely quoted is fine (dialogue), but if every line is wrapped the model quoted them.
    if out and all(_wrapped(ln) for ln in out):
        out = [ln[1:-1].strip() for ln in out]
    if not out:
        raise BadScript("the reply was empty")
    if not MIN_LINES <= len(out) <= MAX_LINES:
        raise BadScript(f"the reply had {len(out)} lines, it needs {MIN_LINES} to {MAX_LINES}")
    return "\n".join(out)


def retry_note(reason: str) -> str:
    return (
        f"\n\n## Your previous reply was rejected\nReason: {reason}.\n"
        "Reply again with only the script, one spoken line per line."
    )


def script_stats(text: str) -> dict:
    lines = [ln for ln in (text or "").splitlines() if ln.strip()]
    words = sum(len(ln.split()) for ln in lines)
    return {"lines": len(lines), "words": words, "seconds": round(words / WPM_ESTIMATE * 60, 1)}
