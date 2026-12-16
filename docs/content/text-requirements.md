# Требования к текстам страниц summaryin

2026-12-16. Основа: правила mictoo (keyword-rules.md 2026-12-03, content-entities, facts.md), данные GSC summaryin за 90 дней (16.09 до 16.12.2026), правила из PROJECT.md. Файл передаётся в DeepSeek вместе с `facts.md` и задачами страницы (`scripts/content-drafts.mjs`). Черновик модели не публикуется без проверки скриптом, аудитов и ручного ревью.

## 1. Интент по типу страницы

Каждый тип страницы закрывает свой интент. Запрос чужого интента не дописывается абзацем на страницу, а получает свою страницу или блок, который что-то делает (выбор, генерация, копирование).

| Тип | URL | Главный ключ | Интент, который страница закрывает | Обязательные блоки |
|---|---|---|---|---|
| Саммари профессии | /resume-summary/<slug>/ | «<role> resume summary» | Готовый абзац 2-4 строки под уровень опыта | Генератор, 20 примеров 6/7/7, анатомия, как адаптировать, power words, FAQ |
| Обязанности профессии | /job-description/<slug>/ | «<role> job description for resume» | Строки обязанностей для раздела опыта | Выбор обязанностей и Copy, названия должностей, как использовать, power verbs, FAQ |
| Без опыта | /no-experience/<slug>/ | «<role> resume with no experience» | Саммари или objective для первой работы | 6 примеров по трём путям, генератор на Entry, что засчитывается, FAQ |
| Инструменты | /tailor-resume-summary/, /linkedin-headline-generator/, /resume-bullet-points/ | название инструмента | Сделать текст здесь и скопировать | Инструмент над первым экраном, короткая инструкция, FAQ |

Запросы, которые приходят не на свою страницу (GSC, 90 дней):

| Запрос | Куда приходит сейчас | Куда должен вести |
|---|---|---|
| «<role> resume objective» | /job-description/phlebotomist/ (3 500 показов) | Блок objective на странице саммари профессии; вкладка Objective генератора |
| «<role> skills for resume» | /job-description/phlebotomist/ (1 500 показов) | Блок навыков с Copy на странице обязанностей |
| «<role> resume summary» | /job-description/caregiver/, /job-description/phlebotomist/ | Своя страница /resume-summary/<slug>/ |
| «<role> resume», «<role> resume examples/template» | /resume-summary/correctional-officer/, /hr-assistant/, /job-description/phlebotomist/ | Целого резюме у нас нет. Страница отвечает своей частью резюме и ссылается на соседние части |
| «<role> certifications for resume» | /job-description/caregiver/ | Блок сертификатов на странице обязанностей |

## 2. Ключ страницы

- Одна точная фраза и 3-5 вариантов. Варианты берутся из GSC страницы и из `relatedKeywords`. Пример для /job-description/caregiver/: точная «caregiver job description for resume», варианты «caregiver duties for resume», «caregiver job description resume», «caregiver responsibilities resume», «in home caregiver job description».
- Title: ключ в начале. H1: ключ целиком.
- Первые 120 слов (H1, короткий ответ, строка под ним): 2 вхождения точной фразы или варианта.
- H2/H3: 3-5 заголовков с ключом или вариантом (как использовать, примеры, навыки или сертификаты, FAQ).
- FAQ: 3-5 вопросов из 5-8 сформулированы как запросы: «What should I put on a caregiver resume?», «Do caregivers need certification on a resume?».
- Плотность: 8-15 точных вхождений на 1000 слов основного текста, варианты сверху ещё 5-10, выше 20 не поднимать. Цифры измерены на нише mictoo (топ Google по «audio to text converter», медиана 11.4). Для summaryin не перемерены, это первая ориентировочная планка.
- Не больше одного вхождения в предложении, не в соседних предложениях. Ключ, который ломает фразу, заменяется вариантом или убирается.
- Не писать вводных «What is a caregiver job description» ради ключа. Каждый блок отвечает на вопрос человека, который пишет резюме.

## 3. Факты и честность

- Всё, что сказано про сайт и инструменты, берётся из `facts.md`. Не упоминать то, что там отмечено как «нет».
- Плейсхолдеры: любое число, работодатель, система, штат, срок пишутся как `[X]`, `[X%]`, `[system]`, `[state]`. Модель не придумывает цифры результатов, зарплаты, отзывы, имена клиентов, работодателей.
- Лицензии и сертификаты: только реальные названия (CNA, HHA, CPR, BLS, First Aid, CDL, TIPS). Требования различаются по штату: писать «many states», «check your state», не утверждать, что сертификат обязателен везде. Пример не может приписывать человеку сертификат, если это не пример с плейсхолдером или явной оговоркой.
- Объём обязанностей в рамках лицензии: caregiver пишет «medication reminders», а не «administered medications»; CNA не делает того, что делает RN.
- Заявления о найме смягчены: «many hiring managers», «often», «can». Без «every recruiter», «the single trait».

## 4. Стиль

- Американский английский. Без кириллицы в данных страниц.
- Без длинного и среднего тире (— и –). Запятая, двоеточие или точка.
- Короткие предложения, абзацы до 3 предложений. Практик объясняет коллеге.
- Запрещённые слова: results-driven, dynamic, seasoned, passionate, highly skilled, proven track record, leverage, detail-oriented professional, seamless, robust, unlock, go-getter, synergy.
- Пример саммари: 2-4 предложения, 30-75 слов (аудит отклоняет меньше 16 и больше 75), без «I», начинается с роли или уровня. Подпись примера (`label`) описывает ситуацию человека («Hospice aide with night-shift experience»), а не «Example 3».
- Ответ FAQ: 2-4 предложения. Короткий ответ под H1 (`shortAnswer`): 40-60 слов, сразу отвечает на запрос, годится как абзац для AI Overview.

## 5. Структура данных и проверки

- Профессия (`professions.json`): name, roleDefault, h1, metaDescription (до 155 символов), shortAnswer, skills (10-14), defaultSkills (3), examples 6/7/7, powerWords (7: word, usage), howToAdapt (4: step, text), faq (5), related (3 существующих слага), relatedKeywords (8-10). Проверка: `npm run audit` (audit-content.mjs).
- Обязанности (`jobDescriptions.json`): titles, duties entry/core/senior, powerVerbs, howToUse, faq, related, relatedKeywords, необязательный certifications. Проверка: audit-job-descriptions.mjs.
- Без опыта: 6 примеров на 3 пути, 20-60 слов (audit-no-experience.mjs).
- Скрипт черновиков отклоняет ответ, если в нём длинное тире, кириллица, число вне скобок, где оно не взято из задач, или неверная структура.

## 6. Процесс

1. Задачи страницы в `docs/content/briefs/<slug>.json`: какой файл и ключ данных, главный ключ и варианты, интенты из GSC, что добавить.
2. `node scripts/content-drafts.mjs <brief>` отправляет в DeepSeek этот файл, `facts.md`, задачи и текущие данные. Черновик пишется в `outputs/content-drafts/` и в исходники не попадает.
3. Ревью: факты, объём обязанностей, плейсхолдеры, естественность ключа. Правки вручную.
4. Перенос в данные, `npm run audit`, сборка, проверка страницы на телефоне.
5. Запись в лог `docs/content/CHANGES.md`: что изменено, сколько правок модели принято и отброшено.
