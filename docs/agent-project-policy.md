<!-- nurtech:project-policy -->
## NurTech: организационная policy

- Канонический шаблон — `NurTechKSA/nurtech-starter`; новые репозитории — `NurTechKSA/<repo>`, private, `main`.
- Authority — live owner-only CRM `https://crm.nurtech.dev`: `GET /api/project-policy` и canonical
  `GET /api/projects/:id/passport`. Проверяй свежие verified policy и точный project/repository mapping.
- Не определяй owner по `gh viewer`, логину или текущему remote. Credential identity может быть личной; repository owner
  всё равно должен быть подтверждённой организацией.
- Offline-каркас `.nurtech/project.json` не проверен и не разрешает external write. Локальный `policyVerifiedAt` и другие
  timestamps сами по себе не доказательство.
- Перед external operation проверь fixed canonical CRM с `redirect: error`, timeout и ограничением ответа, а также точные
  destination `owner/repo`, source commit, scope и operation. Никакого personal fallback.
- Repository и CRM-проект создаёт только central CRM provision. `GITHUB_ORG_TOKEN` остаётся в CRM и не передаётся
  клиентам, агентам или проектным окружениям.
- Repository creation, CRM registration, code push, checks и deployment — отдельные факты. Deploy включается отдельно;
  планируемый домен не является production без подтверждения.
- Retired UpdateDesk webhooks не создавать.
- Корневой `AGENTS.md` — canonical self-contained источник правил проекта; entrypoints только ссылаются на него.
- Пример правил не является авторизацией действия: сохраняй предусмотренные проверки и текущий scope разрешения.
<!-- /nurtech:project-policy -->
