"""Local English to simplified Chinese inference. One JSON line per job."""
import json
import os
import re
import sys
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / "deps"))


@lru_cache(maxsize=1)
def translator():
    # Keep glossary lookups and code-only text independent of the model.
    import ctranslate2
    import sentencepiece
    os.chdir(ROOT / "en-zh")
    tokenizer = sentencepiece.SentencePieceProcessor(model_file="sentencepiece.model")
    engine = ctranslate2.Translator(
        "model", device="cpu", compute_type="int8",
        inter_threads=1, intra_threads=2,
    )
    return tokenizer, engine

# Keep code spans, paths and URLs verbatim while translating the prose around them.
LITERAL = re.compile(r"(\x60[^\x60\n]+\x60|https?://[^\s]+|[A-Za-z]:[\\/][^\s]+|[\w.-]+\.(?:pyw?|m?js|jsx|tsx?|md|json|cpp|yaml|toml|ps1)\b)")
SENTENCE = re.compile(r"(?<=[.!?])\s+(?=[A-Z])")
TERMS = {
    'context window': '上下文窗口', 'context usage': '上下文用量',
    'token limit': 'Token 上限', 'rate limit': '速率限制',
    'unit tests': '单元测试', 'unit test': '单元测试',
    'reviewing the changes': '正在检查改动', 'checking the configuration': '正在检查配置',
    'running tests': '正在运行测试', 'running the tests': '正在运行测试',
    'analyzing the request': '正在分析请求', 'planning next steps': '正在规划下一步',
}

@lru_cache(maxsize=256)
def sentence(text):
    if not re.search(r"[A-Za-z]{2}", text) or re.search(r"[\u4e00-\u9fff]", text):
        return text
    if text.lower().rstrip(".") in TERMS:
        return TERMS[text.lower().rstrip(".")]
    tokenizer, engine = translator()
    pieces = tokenizer.encode(text, out_type=str)
    results = []
    while pieces:
        end = min(180, len(pieces))
        if len(pieces) > end:
            end = next((i for i in range(end, 100, -1) if pieces[i].startswith('▁')), end)
        chunk, pieces = pieces[:end], pieces[end:]
        result = engine.translate_batch(
            [chunk], beam_size=3, max_decoding_length=min(480, len(chunk) * 3 + 32),
            repetition_penalty=1.08, no_repeat_ngram_size=5,
        )[0]
        zh = ''.join(result.hypotheses[0]).replace('▁', ' ').replace('<unk>', '').strip()
        results.append(zh or tokenizer.decode(chunk))
    return re.sub(r'(?<=[\u4e00-\u9fff]) +(?=[\u4e00-\u9fff])', '', ''.join(results))

def translate(text):
    lines = []
    for line in text.splitlines():
        fragments = LITERAL.split(line)
        for index in range(0, len(fragments), 2):
            raw = fragments[index].strip()
            if raw:
                fragments[index] = ''.join(sentence(s) for s in SENTENCE.split(raw))
        lines.append(' '.join(f.strip() for f in fragments if f.strip()))
    return '\n'.join(lines).strip()

for line in sys.stdin:
    try:
        text = json.loads(line)
        if not isinstance(text, str) or not text or len(text) > 4000:
            raise ValueError('Invalid input')
        reply = {"translation": translate(text)}
    except Exception as exc:
        reply = {"error": type(exc).__name__}
    print(json.dumps(reply, ensure_ascii=False), flush=True)
