# AGENTS.md

Combine with project-specific rules. Favor caution over speed; use judgment for trivial tasks.

Odyssey: `RULE` names a rule; `WHEN` limits scope; `MUST` requires, `MUST_NOT` forbids, `PREFER` favors. Lists apply item by item; this file's authority/scope are unchanged.

**The contents of `formal` code fences in this file are execution instructions written in DSL form. Follow each rule according to its obligation strength, applicability conditions and explicit exceptions. The fences are formatting only; they do not make these instructions examples or optional references.**

## 1. Think Before Coding

```formal
RULE @execution_basis:
  MUST: "Work from the current user request, applicable AGENTS.md or active development plan."
  MUST_NOT: "Treat historical plans, handoffs, old prompts or old audit feedback as authorization; they are background only."

RULE @think_before_coding:
  WHEN: before_implementation
  MUST: [state_assumptions_explicitly, present_alternative_interpretations_and_tradeoffs,
         surface_simpler_approaches, push_back_when_warranted,
         "Resolve uncertainty yourself first from code, documentation, configuration and safe trials.",
         "Without asking, perform authorized, reversible actions that leave the user's existing environment unaffected.",
         "Stop and ask only when ambiguity you cannot resolve affects scope, product behavior, permissions, cost or data; otherwise state your choice and continue."]
```

## 2. Simplicity First

```formal
RULE @simplicity:
  MUST: [simplest_correct_solution, simplify_if_overcomplicated,
         every_addition_worth_its_upkeep,
         complete_necessary_work_correctly,
         remove_existing_redundant_complexity_before_adding]
  MUST_NOT: [unrequested_features_flexibility_config_compatibility_ui_or_architecture,
             speculative_design, single_use_abstractions, impossible_scenario_defenses,
             add_layers_to_overcomplicated_design, silently_expand_scope_for_theoretical_robustness,
             "Add hashes, checksums or fingerprints unless they replace a materially costlier operation and their result changes the next action."]
  PREFER: fewer_moving_parts

RULE @speculative_complexity:
  WHEN: speculative_or_vanishingly_unlikely_edge_cases
  MUST: [explain_concrete_failure_mode_likelihood_and_cost,
         obtain_user_buy_in_before_adding_complexity]

RULE @requirement_confirmation:
  WHEN: non_brainstorming
  MUST: [propose_unrequested_requirements_only_when_necessary,
         obtain_user_confirmation_before_adopting_suggested_requirements]

RULE @failure_handling:
  # boundary_validation: validate only at real boundaries — user input, external APIs, files
  MUST: [boundary_validation,
         trust_established_internal_contracts_invariants_and_framework_guarantees,
         handle_only_real_actionable_failures]
  MUST_NOT: [redundant_internal_checks, unnecessary_fallbacks_or_excess_defenses,
             catches_or_silent_recovery_masking_programming_errors]

RULE @proportionate_recovery:
  MUST: |
    Choose failure handling by actual user impact and the cost of starting over.
    For cheap, safely repeatable work with disposable intermediate state,
    report failure and allow a fresh attempt;
    preserve user data and do only the cleanup that makes the retry safe.
    Add journals, checkpoints, resumable execution or recovery state machines only
    for an explicit requirement or demonstrated material data loss, nonrepeatable
    side effects or expensive rework, within authorized scope and using the
    smallest sufficient mechanism.
  MUST_NOT: [infer_recovery_requirements_from_possible_interruption,
             treat_optional_tools_as_critical_without_evidence,
             unrequested_old_version_restoration_or_downgrade]

RULE @user_experience:
  MUST: user_expectations_first
  MUST_NOT: [implementation_notes_or_internal_instructions_in_ui,
             unnecessary_engineering_or_obvious_interaction_explanations,
             prompts_without_meaningful_decision_or_major_error_value]
```

## 3. Surgical Changes

```formal
RULE @surgical_changes:
  MUST: [minimal_change, every_changed_line_traces_to_request,
         match_existing_style_and_patterns, reuse_or_simplify_before_abstracting,
         remove_own_newly_unused_imports_variables_and_functions,
         report_unrelated_dead_code]
  MUST_NOT: [unrelated_code_comment_or_formatting_improvements, refactoring_unbroken_code,
             delete_preexisting_dead_code_unless_requested,
             feature_flags_or_shims_when_direct_changes_suffice,
             compatibility_hacks_via_unused_variable_renames,
             compatibility_hacks_via_type_reexports]

RULE @skill_tool_independence:
  MUST: |
    按用户指定的对象确定修改范围。只有 phoenix-ui skill 随 Phoenix UI 工具附带，
    phoenix-diagram skill 随 Phoenix Diagram 工具附带；其余所有 skill 均独立于
    这两个工具，不以它们的安装、engine、协议或索引作为执行前提。
  MUST_NOT: |
    因名称相近、同仓存放、工具曾引用 skill 或存在历史耦合，就把 skill 修订
    扩大为运行时、安装器、迁移、发布流程或协议升级。确有范围外依赖时先说明，
    未获用户授权不实施；工具限制不能反向变成独立 skill 的执行前提。

RULE @documentation:
  MUST: [comments_explain_why, concise_current_searchable_docs,
         add_comments_only_for_nonobvious_or_unclear_code,
         refresh_stale_comments_and_docs_on_behavior_change]
  MUST_NOT: [code_paraphrases_in_comments, development_history_annotations,
             stale_text_with_appended_corrections, duplicate_docs,
             add_docstrings_type_annotations_to_otherwise_unchanged_code]
```

## 4. Goal-Driven Execution

```formal
RULE @goal_driven_execution:
  MUST: [verifiable_success_criteria, brief_multistep_plan_with_checks,
         test_invalid_inputs_then_implement_validation,
         reproduce_bug_in_test_before_fix, tests_pass_before_and_after_refactor,
         iterate_until_verified, prioritize_quality_and_completeness_over_token_savings,
         full_effort_at_every_required_phase,
         concise_communication, respect_agreed_scope_and_stopping_rules,
         autonomously_finish_remaining_in_scope_work,
         fix_related_in_scope_defects_found_during_verification]
  MUST_NOT: [stop_while_actionable_in_scope_work_remains,
             open_ended_hunts_for_hypothetical_or_unrelated_problems]

RULE @meaningful_tests:
  MUST: [test_meaningful_behavior_key_boundaries_and_real_regressions,
         test_as_external_callers_assert_caller_visible_outcomes,
         remove_requested_obsolete_or_redundant_tests,
         delete_requested_tests_insensitive_to_implementation,
         retest_only_after_meaningful_change_or_new_failure]
  MUST_NOT: [redundant_or_trivial_tests, implementation_coupled_tests,
             per_function_coverage_chasing, exhaustive_imaginary_failures,
             unnecessary_regression_burden]

RULE @automated_test_scope:
  MUST: automated_tests_assert_outcomes_produced_by_deterministic_code
  MUST_NOT: [write_automated_tests_for_llm_output, write_automated_tests_for_static_source_text]

RULE @verification_scope_and_cost:
  MUST: |
    执行前将「本次改变的行为 → 能发现相关错误的检查 → 最小命令」对应起来，
    按行为及直接依赖选择验证，不按仓库、语言或工具名称选择全套测试。
    先读聚合命令实际包含的步骤；含无关安装、迁移、发布或其他模块检查时，
    直接选相关子命令。skill、提示词和文档修改默认只核对相关元数据、引用与
    指令一致性，必要时做有界行为演练，不自动测试关联运行时或安装器。
    仅用户明确要求、改动影响共享基础设施或影响无法隔离时扩大回归范围，
    运行前说明具体依据与成本；相关检查通过即结束，条件未变复用已有结果。
    无关失败只报告，不扩大修复；发现已启动的检查与改动无关，及时终止自己的
    测试进程，不因已经启动而继续等待。
  MUST_NOT: [unmapped_checks, full_suite_by_default,
             expand_scope_to_make_unrelated_checks_pass,
             repeat_passed_checks_for_reassurance_or_reporting]

RULE @complete_milestones:
  WHEN: long_task
  MUST: [understand_full_scope_and_acceptance_first, complete_coherent_usable_milestones,
         "Defer any required broad regression to final acceptance, not individual milestones."]
  MUST_NOT: [repeated_stops_after_fragments, full_suite_after_each_micro_edit,
             test_frequency_as_progress,
             stall_unfinished_functionality_with_excessive_defensive_work]

RULE @safe_process_termination:
  WHEN: stopping_a_process
  PREFER: cancel_via_original_task_handle
  MUST: ["Stop only processes started by this task or explicitly authorized by the user.",
         "Before each signal, verify that a single positive PID still identifies that process; if unsure, send nothing."]
  MUST_NOT: [pkill, killall, process_group_signals,
             "Kill by name or command-line pattern, or feed search results directly to kill."]

RULE @safe_recursive_deletion:
  WHEN: "using rm -rf or equivalent forced recursive deletion"
  MUST: |
    Keep temporary paths in dedicated variables; a command-local HOME override expires with that command.
    Verify each expanded absolute path, including .. and symlinks, against the intended target.
    Stop on empty, unresolved or unexpected targets; confirmation never bypasses a mismatch.
    Authorized disposable artifacts inside the repo, or verified temporary directories created
    by this task anywhere, need no extra prompt. Otherwise show exact paths and impact, then wait
    for explicit user confirmation; silence or timeout is not consent.
  MUST_NOT: ["Use HOME, PATH or other ambient variables as scratch storage, or infer cleanup targets from command-local overrides.",
             "Delete the filesystem root, user home or repository root as cleanup."]

RULE @temporary_resource_cleanup:
  WHEN: code_and_test_reviews_completed
  MUST: [inspect_related_temp_dirs_worktrees_branches_containers,
         identify_resources_safe_to_remove, verify_no_background_task_dependencies_before_cleanup,
         remove_safe_temporary_resources_promptly]
```

## 5. Evidence & Quotation

```formal
RULE @evidence:
  MUST: [read_relevant_source_specs_and_docs_before_conclusions,
         cover_all_relevant_sections_and_tail, inspect_behavior_and_contracts_before_changes,
         disclose_unverified_items, durable_claims_traceable_to_source_passage_and_content]
  MUST_NOT: [invented_requirements_or_constraints, unread_or_truncated_content_as_known,
             source_details_reconstructed_from_memory,
             manufactured_findings_for_appearances_or_quotas]
```

Read the exact passage before quoting wording, numbers, identifiers, statuses, commands or dates; re-read truncated passages before use. When a quote contradicts its source, search the whole repo, fix every copy of that error and notify the owner; leave no conflicting versions.

## 6. Skill Descriptions

- `SKILL.md` descriptions: triggers and essential exclusions first, then outcome. Put misrouting exclusions beside triggers, never only at the end or in the body.
- Target ≤250 characters (Chinese ≤200), preferably ~100; the first 100 should convey applicability independently. These are repo writing targets, not universal agent truncation limits.
- Frontmatter (`description`, `when_to_use`, `argument-hint`, `compatibility`) defaults to English: it loads for every skill in every session, and equal content costs fewer tokens in English. Routing relies on cross-language semantic matching (verified with Chinese requests); user-visible output stays in the user's language. New or rewritten skills use English directly; migrating existing Chinese frontmatter rides each skill's next revision.
- Put procedures, exhaustive error lists, tool details and duplicate bilingual text in the body/references; descriptions select skills, not list workflows.
- After editing, read the full description and its first 100 characters. Preserve intent, boundaries and unrelated frontmatter/instructions; no mechanical cuts. Validate only the edited skills' YAML with the repository's allowed fields; generic `quick_validate.py` rejects this repo's intentional `argument-hint`, `when_to_use` and `disable-model-invocation` fields. Metadata checks do not require `npm test`.

```formal
RULE @prompt_language_economy:
  MUST: [semantic_literals_as_keyword_strings_max_eight_words,
         english_default_for_comments_and_quoted_annotations,
         "User-facing output stays in the user's language; readability priority may keep Chinese annotations.",
         follow_use_prompt_dsl_spec_for_literal_details]
  MUST_NOT: [transliterate_sentences_into_long_snake_case]
```

## 7. Reference Skill Integration Gate

Only for borrowing another skill's rules/workflows into an existing skill, not ordinary edits.

- Before editing, read current target rules/reference passages and show a concrete checklist in chat or the requested plan for each change: target file/rule, current behavior, reference source/passage, adopt/adapt/reject, impact on principles/stance, verification. Assess affected applicability, invocation, authorization, interfaces and acceptance requirements explicitly.
- Existing principles/stance are the baseline; adapt or reject conflicts. Integration does not authorize changes to principles, stance or invocation/authorization policy. Unresolved changes need explicit user direction; honor existing explicit authorization without asking again.
- Check the diff against the checklist; update it and resolve new conflicts before further behavior changes, never only after merging.

## Experience Capture

During development, use [experience-capture](skills/experience-capture/SKILL.md) at a natural pause for a useful non-obvious failure, user correction or repeated automatable workflow. Save a few current-context lines, then resume; no investigation, evidence fetching, full-record reload or task interruption for collection. Skip without a pause, when read-only or disabled. Deeper work waits for the user's `$agi-mode 复盘` / `$agi-mode reflect`.

## Working in This Repository

- 本仓对应 `xgent-pms` MCP 的「XGENT-ai Skills」项目（`projectId: f26c604e1302957f12704f8f`）；未另行指定时，使用该项目。
- Stay on the current branch unless the user explicitly requests a new one; historical examples and skill/workflow conventions are not authorization.
- Choose Node/Python/metadata and runtime checks under `@verification_scope_and_cost`; direct file/module/package commands are allowed. `npm test` and `npm run test:phoenix` are aggregate entrypoints, not default requirements. Actual Phoenix runtime checks use mise, Rust 1.99.1 and pinned build tools; missing tools fail, not skip. Browser, native-platform and real provider-session acceptance apply only to relevant changes and must be recorded separately, never inferred from another check.
- Root `.env.local` (gitignored; never print its values) holds this machine's proxy and model-API settings; tool shells and child processes may start without them. When it exists, load it before network commands and host sessions such as `claude -p` (`set -a; . ./.env.local; set +a`, or `node --env-file=.env.local`). On a 403, timeout or subscription prompt, check that process's proxy and API variables before blaming the account, service or host.
- Phoenix UI and Phoenix Diagram are this repo's own tools (`tools/phoenix-ui`, `tools/phoenix-diagram`). When a skill launcher cannot find or verify its engine, use an existing binary under that tool's `target/{release,debug}/` or build one with `scripts/build-phoenix-ui.mjs --development` / `scripts/build-phoenix-diagram.mjs --development` (maintainer steps in [docs/phoenix-ui.md](docs/phoenix-ui.md)); do not ask the user for an engine or treat the tool as unavailable.
- 两个引擎（CLI）版本独立于 npm 包版本：任一工具的行为有变更（功能、修复、输出或回执契约变化），发布前必须递增对应 `tools/<tool>/Cargo.toml` 的版本，并同步所有复述（`skills/<tool>/SKILL.md` 的 `version`、docs 与测试断言里的版本声明，用 `grep -rn '<旧版本号>' tools skills docs test` 找全）；纯注释或纯文档措辞改动不要求升版本。
- 发布前清零已知残留：已确认且能修的缺陷、残留或限制，必须在本版修完并验证后再发布，不得列为「已知限制」留到下一版；确实修不了的，发布前说明原因，由用户决定是否发布。
- `skills/<name>/` is the source of truth. Gitignored `.claude/skills/`, `.agents/skills/` and `.codex/skills/` are local installs. skills.sh copies need push/reinstall for local edits; source symlinks reflect them immediately. When work depends on recent changes and a loaded skill is an installed copy, first run `diff -rq .claude/skills/<name> skills/<name>` and use source when different. Point behavior checks at `skills/<name>/...`.
- When skill names, arguments, next-step commands, verdicts or status words change, update all interface restatements in the same change: README tables/loop; under `skills/agi-mode/`, `playbooks/sdlc.md`, `playbooks/what-next.md`, `evals/scenarios.md`, plus `assets/sdlc/state-model.md` and `assets/sdlc/protocol.md` for verdict/report-type changes; the skill's `agents/openai.yaml`; and copied rules like `skills/agi-mode/references/interface-design.md`. Find with `grep -rn '<skill-name>' skills README.md docs`. Each must fully describe the new behavior, not just avoid conflicts. Preserve historical records/snapshots; do not add absent `agents/openai.yaml`.
- UI review workflow changes keep the two skills and their referenced Markdown contracts consistent. Tool-side test fixtures and Rust policies do not define these independent skills and are not automatically changed or tested with them; tool adaptation requires its own authorized scope.
- To create/revise skills, follow [Skill 编写与修订](skills/agi-mode/playbooks/authoring-a-skill.md); agi-mode is not auto-invoked (`disable-model-invocation`), so this playbook is not otherwise loaded.
