import re


def detect_language(text: str) -> str:
    """
    根据文本中的 Unicode 字符范围自动检测语言。
    始终返回一个具体的语种字符串（绝不返回 "Auto"），
    供 Qwen3-TTS 的 generate_custom_voice(language=...) 使用。

    检测优先级：Japanese > Korean > Chinese > English (fallback)
    """
    if not text or not text.strip():
        return "Chinese"  # 空文本默认中文

    sample = text[:300]

    # 日文：平假名 + 片假名
    jp_chars = len(re.findall(r'[\u3040-\u309f\u30a0-\u30ff]', sample))
    # 韩文：韩文音节 + 韩文字母
    kr_chars = len(re.findall(r'[\uac00-\ud7af\u1100-\u11ff\u3130-\u318f]', sample))
    # 中文：CJK 统一汉字（基本区 + 扩展A）
    cjk_chars = len(re.findall(r'[\u4e00-\u9fff\u3400-\u4dbf]', sample))

    total = len(sample)
    if total == 0:
        return "Chinese"

    # 日文特有假名占比 > 10% → 日文
    # （注：日文也大量使用汉字，但假名是区分日文和中文的关键）
    if jp_chars / total > 0.1:
        return "Japanese"

    # 韩文字符占比 > 10% → 韩文
    if kr_chars / total > 0.1:
        return "Korean"

    # CJK 汉字占比 > 15% → 中文
    # （阈值稍高以避免把含少量汉字的日文误判为中文）
    if cjk_chars / total > 0.15:
        return "Chinese"

    # 默认英文（覆盖所有拉丁字母系语言，是最安全的 fallback）
    return "English"


def sanitize_for_tts(text: str) -> str:
    """
    清洗大模型回复文本，去除 markdown 格式和特殊字符，
    避免 TTS 模型因特殊符号产生乱码语音。

    注意：只用于送给 TTS 模型的文本，不影响显示给用户的原始文本。
    """
    if not text:
        return text

    # 移除代码块 ```...```
    text = re.sub(r'```[\s\S]*?```', '', text)

    # 移除行内代码 `...` → 保留内容
    text = re.sub(r'`([^`]*)`', r'\1', text)

    # 移除 markdown 标题标记 ## ...
    text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)

    # 移除粗体/斜体 **text**, *text*, __text__, _text_
    text = re.sub(r'\*{1,3}(.*?)\*{1,3}', r'\1', text)
    text = re.sub(r'_{1,3}(.*?)_{1,3}', r'\1', text)

    # 移除删除线 ~~text~~
    text = re.sub(r'~~(.*?)~~', r'\1', text)

    # 移除 markdown 链接 [text](url) → 保留 text
    text = re.sub(r'\[([^\]]*)\]\([^)]*\)', r'\1', text)

    # 移除独立 URL
    text = re.sub(r'https?://\S+', '', text)

    # 移除列表标记 (- item, * item, + item)
    text = re.sub(r'^[\s]*[-*+]\s+', '', text, flags=re.MULTILINE)

    # 移除数字列表标记 (1. item)
    text = re.sub(r'^[\s]*\d+\.\s+', '', text, flags=re.MULTILINE)

    # 移除 HTML 标签
    text = re.sub(r'<[^>]+>', '', text)

    # 移除表情符号（常见 Unicode 范围）
    text = re.sub(
        r'[\U0001F600-\U0001F64F'   # Emoticons
        r'\U0001F300-\U0001F5FF'    # Misc Symbols and Pictographs
        r'\U0001F680-\U0001F6FF'    # Transport and Map
        r'\U0001F1E0-\U0001F1FF'    # Flags
        r'\U00002702-\U000027B0'    # Dingbats
        r'\U0001FA00-\U0001FA6F'    # Chess Symbols
        r'\U0001FA70-\U0001FAFF'    # Symbols and Pictographs Extended-A
        r'\U00002600-\U000026FF'    # Misc symbols
        r']+', '', text
    )

    # 合并多余换行
    text = re.sub(r'\n{3,}', '\n\n', text)

    # 合并多余空格
    text = re.sub(r' {2,}', ' ', text)

    return text.strip()
