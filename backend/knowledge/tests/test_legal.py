from knowledge import legal

RU_CODE = """Трудовой кодекс Республики Узбекистан
РАЗДЕЛ I. ОБЩИЕ ПОЛОЖЕНИЯ
Статья 1. Отношения, регулируемые настоящим Кодексом
Настоящий Кодекс регулирует трудовые отношения.
См. предыдущую редакцию.
Статья 131-1. Ежегодный отпуск
Работникам предоставляется ежегодный отпуск."""

UZ_LATN_CODE = """Oʻzbekiston Respublikasining Mehnat kodeksi
1-modda. Ushbu Kodeks bilan tartibga solinadigan munosabatlar
Ushbu Kodeks mehnat munosabatlarini tartibga soladi.
Oldingi tahrirga qarang.
2-modda. Asosiy vazifalar
Vazifalar quyidagilardan iborat."""

UZ_CYRL_CODE = """1-модда. Умумий қоидалар
Матн.
2-модда. Иккинчи модда
Яна матн."""


def test_split_articles_ru_keeps_preamble_and_articles():
    sections = legal.split_articles(legal.clean_legal_text(RU_CODE))
    headings = [heading for heading, _ in sections]
    assert headings == [
        "",
        "Статья 1. Отношения, регулируемые настоящим Кодексом",
        "Статья 131-1. Ежегодный отпуск",
    ]
    assert "трудовые отношения" in sections[1][1]


def test_split_articles_uzbek_latin_and_cyrillic():
    latn = legal.split_articles(legal.clean_legal_text(UZ_LATN_CODE))
    cyrl = legal.split_articles(UZ_CYRL_CODE)
    assert [h for h, _ in latn if h] == [
        "1-modda. Ushbu Kodeks bilan tartibga solinadigan munosabatlar",
        "2-modda. Asosiy vazifalar",
    ]
    assert [h for h, _ in cyrl if h] == ["1-модда. Умумий қоидалар", "2-модда. Иккинчи модда"]


def test_split_articles_returns_none_without_articles():
    assert legal.split_articles("1. Утвердить регламент.\n2. Контроль возложить.") is None


def test_clean_legal_text_drops_edition_notes():
    cleaned = legal.clean_legal_text(RU_CODE + "\n" + UZ_LATN_CODE)
    assert "См. предыдущую редакцию" not in cleaned
    assert "Oldingi tahrirga qarang" not in cleaned
    assert "Ежегодный отпуск" in cleaned


def test_article_key_is_language_independent():
    assert legal.article_key("Статья 131-1. Ежегодный отпуск") == "131-1"
    assert legal.article_key("131-1-modda. Yillik taʼtil") == "131-1"
    assert legal.article_key("12-модда. Матн") == "12"
    assert legal.article_key("") == ""


def test_build_chunks_one_per_short_article_with_title_in_embed_input():
    chunks = legal.build_chunks("Трудовой кодекс", RU_CODE)
    assert [c.heading for c in chunks][-2:] == [
        "Статья 1. Отношения, регулируемые настоящим Кодексом",
        "Статья 131-1. Ежегодный отпуск",
    ]
    last = chunks[-1]
    assert last.text.startswith("Статья 131-1. Ежегодный отпуск\n")
    assert last.embed_input.startswith("Трудовой кодекс\n")


def test_build_chunks_splits_long_article_keeping_heading():
    body = " ".join(f"слово{i}" for i in range(900))
    text = f"Статья 5. Длинная статья\n{body}\nСтатья 6. Короткая\nТекст."
    chunks = [c for c in legal.build_chunks("Кодекс", text, max_words=300, overlap=20)
              if legal.article_key(c.heading) == "5"]
    assert len(chunks) >= 3
    assert all(c.heading.startswith("Статья 5. Длинная статья") for c in chunks)
    assert all(c.text.startswith("Статья 5. Длинная статья") for c in chunks)
    assert all(legal.article_key(c.heading) == "5" for c in chunks)


def test_build_chunks_falls_back_to_size_chunks_for_regulations():
    text = "\n\n".join(f"{i}. Пункт регламента номер {i}. " + "текст " * 80 for i in range(1, 8))
    chunks = legal.build_chunks("Административный регламент", text, max_words=200, overlap=20)
    assert len(chunks) >= 3
    assert all(c.heading == "" for c in chunks)
    assert all(c.embed_input.startswith("Административный регламент\n") for c in chunks)


def test_long_single_line_article_keeps_only_the_label_as_heading():
    words = " ".join(f"soʻz{i}" for i in range(400))
    text = f"1-modda. Qisqa\nMatn.\n3-modda. {words}\n4-modda. Oxirgi\nMatn."
    chunks = [c for c in legal.build_chunks("Qonun", text, max_words=300, overlap=20)
              if legal.article_key(c.heading) == "3"]

    assert len(chunks) == 2
    assert all(c.heading == "3-modda." for c in chunks)
    assert all(len(c.text.split()) <= 300 + 1 for c in chunks)
