"""우주 탐사대 대작전 (Star Expedition) — Streamlit 앱

게임 본체는 project-2/ 의 HTML/CSS/JavaScript 파일이 원본이다.
이 파일은 그 파일들을 읽어 하나의 HTML로 합쳐 Streamlit 화면 안에
그대로 띄우기만 한다. 그래서 게임을 수정하면 Streamlit 앱에도
자동으로 반영된다.

실행:  streamlit run streamlit_app.py
배포:  Streamlit Community Cloud (share.streamlit.io) 에서
       저장소 ramius-deepseek/muse-demo, 브랜치 main,
       메인 파일 streamlit_app.py 를 선택해 Deploy.
"""

from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

GAME_DIR = Path(__file__).parent / "project-2"


def build_game_html() -> str:
    """project-2 게임 파일들을 하나의 HTML 문자열로 합친다."""
    html = (GAME_DIR / "index.html").read_text(encoding="utf-8")
    css = (GAME_DIR / "styles.css").read_text(encoding="utf-8")
    js = (GAME_DIR / "script.js").read_text(encoding="utf-8")
    html = html.replace(
        '<link rel="stylesheet" href="styles.css">',
        f"<style>\n{css}\n</style>",
    )
    html = html.replace(
        '<script src="script.js"></script>',
        f"<script>\n{js}\n</script>",
    )
    return html


def main() -> None:
    st.set_page_config(
        page_title="우주 탐사대 대작전 — Star Expedition",
        page_icon="🚀",
        layout="wide",
    )
    # Streamlit 기본 여백과 메뉴를 줄여 게임이 화면을 최대한 쓰게 한다.
    st.markdown(
        """
        <style>
          .block-container { padding-top: 0.5rem; padding-bottom: 0.5rem; }
          header[data-testid="stHeader"] { display: none; }
          footer { display: none; }
        </style>
        """,
        unsafe_allow_html=True,
    )
    components.html(build_game_html(), height=820, scrolling=False)


if __name__ == "__main__":
    main()
