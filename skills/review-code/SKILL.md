---
name: review-code
argument-hint: "[plan] [uncommitted/commit/A..B/base branch] [prior report] [recheck/full review] [issue IDs/file scope] [report path] [chat only]"
description: "Review code diffs, commits, branch ranges or a plan's registered commits, and recheck fixes; not for plan-only review, repo-wide audits or direct repair. Verify prior issues, regressions and plan completion; save a report with a clear verdict."
disable-model-invocation: true
---

# review-code · 代码变更评审

按以下 ODC 声明完成代码变更评审；列表逐项适用。引用路径相对本文件解析，按阶段读取：

- 确定模式与版本时读 [输入范围与 Git 取证](references/git-scopes.md)。
- 理解行为与选择审查深度时读 [审查视角与取舍](references/review-lenses.md)。
- 确定报告路径、复审约定、问题格式与验收判定时读 [问题与报告合同](references/report-contract.md)。

```formal
INTENT:
  GOAL: assess_actionable_defects_and_promised_behavior_of_code_changes
  SCOPE: [requested_diff, relevant_cross_file_impact, requirement_compliance,
          whole_plan_completion_in_plan_mode, unneeded_defenses_tests_and_comments,
          verification_evidence, repair_effect_recheck]
  SUCCESS: [evidence_grounded_conclusions, explicit_coverage_and_limits,
            complete_report_delivered]
  NON_GOALS: [plan_only_review, whole_repository_audit, unrequested_repairs]

RULE @review_standard:
  MUST: codex_native_review_defect_threshold
  MUST_NOT: finding_count_as_quality_metric

RULE @review_boundary:
  MUST: [code_and_plan_read_only_by_default,
         "计划只按 @execution_status 改顶部执行状态一行"]
  MUST_NOT: [automatic_repairs, automatic_plan_progress_updates, automatic_commits,
             automatic_pr_comments, automatic_pr_approval]

RULE @authorized_repairs:
  WHEN: user_also_authorized_repairs
  MUST: [preserve_original_review_baseline_before_repairs,
         distinguish_post_repair_recheck_results]

RULE @runtime_context:
  MUST: [discover_target_repository_paths_stack_rules_and_tools_at_runtime,
         follow_user_language, work_independently_of_locally_installed_codex_cli_or_community_skills]

WORKFLOW @review_code:
  DO: [read_applicable_instructions_and_summarize_intent,
       resolve_and_freeze_review_scope_and_report_path,
       mark_plan_in_review_per_execution_status,
       establish_coverage_checklist,
       check_whole_plan_completion_in_plan_mode,
       recheck_previous_issues_when_applicable,
       read_diff_and_trace_required_behavior,
       validate_and_countercheck_candidate_findings,
       obtain_missing_evidence_within_review_boundary_before_adjudication,
       adjudicate_and_recheck_snapshot_consistency,
       write_and_reread_complete_report_unless_chat_only,
       update_plan_execution_status_per_rule,
       write_registered_project_status_after_primary_artifact_delivery_when_allowed,
       deliver_verdict_report_link_and_next_step_commands]
  OUTPUT: code_change_review_report
```

## 1. 确定审查对象

```formal
RULE @scope_evidence:
  MUST: [read_repository_subdirectory_and_review_specific_instructions,
         summarize_change_intent_in_one_sentence,
         distinguish_explicit_user_requirements_from_code_inferred_intent,
         resolve_input_using_git_scopes_reference,
         freeze_repository_root_mode_base_and_target_sha,
         freeze_worktree_snapshot_file_limits_and_optional_plan_version]
  MUST_NOT: missing_commit_message_automatically_stops_review

RULE @plan_default:
  WHEN: only_development_plan_given_without_another_explicit_mode
  MUST: use_plan_registered_commits_and_current_uncommitted_changes_as_scope

RULE @uncommitted_default:
  WHEN: no_mode_specified_and_uncommitted_changes_exist_and_plan_default_does_not_apply
  MUST: declare_uncommitted_mode

RULE @initial_review_without_target:
  WHEN: initial_review_with_clean_worktree_and_no_explicit_target
  MUST: ask_for_review_target
  MUST_NOT: [silently_choose_latest_commit, silently_choose_default_main_branch]

RULE @ambiguous_scope:
  WHEN: conflicting_modes_or_missing_ref_or_ambiguous_range_endpoints
  MUST: [clarify_affected_scope, allow_independent_instruction_reading]
  MUST_NOT: [silently_replace_baseline, silently_expand_to_whole_repository]

RULE @coverage_checklist:
  MUST: [resolve_report_path_using_report_contract,
         list_changed_files_and_behaviors_required_upstream_and_downstream,
         list_plan_scope_if_any_verification_methods_and_evidence_gaps,
         include_report_write_and_reread]
```

## 修复效果复审

```formal
RULE @recheck_selection:
  WHEN: explicit_recheck_or_plan_mode_with_existing_code_review_report
  MUST: [enable_repair_effect_recheck, read_report_contract_recheck_terms,
         default_to_highest_report_round_as_previous_in_plan_mode,
         honor_explicit_full_review_request_with_full_review_process,
         locate_previous_report_from_user_input_context_round_or_explicit_record_link]
  MUST_NOT: choose_ambiguous_previous_report_by_latest_file_mtime
  ON_UNMET: clarify_only_ambiguous_scope

RULE @recheck_coverage:
  WHEN: repair_effect_recheck
  MUST: [default_cover_open_and_unverified_previous_items_and_direct_repair_regressions,
         honor_user_selected_ids_or_scope_and_mark_others_unreviewed,
         recheck_each_open_issue_in_current_code,
         inspect_repair_diff_for_newly_introduced_or_activated_defects,
         "已关闭的问题只在本次改动碰到其代码、依赖或前提时重查；其余沿用关闭结论，报告用一句话写明数量与来源报告，不逐项重列",
         "旧问题仍未关闭时，按问题的整类情况写明关闭条件，不只补一个新反例",
         "整份计划复审沿用最近一次整份计划核对中仍有效的证据，结合其后各轮报告，只补核未通过、未覆盖或受改动影响的项及新增提交登记；即使上轮仅局部通过、此后没有新代码，也要完成 @plan_completion_gate，不能把局部结论当作整份计划结论",
         "顺带发现、上轮已审范围内就有的问题标为「首轮漏检」：P0/P1 或使验收路径走不通的照常要求修复；P2 交用户按 @p2_only_decision 决定"]
  MUST_NOT: ["为找首轮漏检的问题重查整份计划或未受影响的代码",
             require_old_issue_to_overlap_repair_diff,
             require_old_issue_to_be_introduced_by_current_repair,
             present_remaining_old_issue_as_new_finding]

RULE @missing_previous_report:
  WHEN: recheck_requested_without_usable_previous_report
  MUST: allow_current_target_review
  MUST_NOT: claim_previous_issues_individually_closed

RULE @recheck_versions:
  WHEN: repair_effect_recheck
  MUST: [distinguish_previous_review_baseline_repair_diff_and_current_checked_version,
         derive_and_declare_diff_from_parseable_report_version_when_user_omits_new_diff,
         recheck_evidenced_old_issues_and_limit_new_issue_check_when_diff_is_unknown,
         recheck_old_issues_even_with_clean_worktree]
  MUST_NOT: [apply_initial_no_diff_rule_to_skip_old_issue_recheck,
             claim_full_original_change_review_from_repair_increment_only]

RULE @recheck_delivery:
  WHEN: repair_effect_recheck
  MUST: [apply_new_finding_gates_only_to_new_findings,
         output_issue_by_issue_recheck_table_using_source_ids,
         preserve_previous_report_links_and_versions,
         default_save_new_report_and_preserve_historical_conclusions,
         link_independent_review_record_to_previous_round_when_ledger_enabled]
  MUST_NOT: partial_pass_overwrites_previous_unchecked_scope
```

```text
$review-code BASE_SHA..FIXED_SHA，对照 goal/LOGIN.code-review.md 复审修复效果，逐项记录结果。
```

## 2. 理解需求与行为

```formal
RULE @behavior_context:
  MUST: [read_complete_diff_before_risk_directed_context,
         inspect_relevant_functions_callers_models_permission_boundaries_tests_and_configuration,
         use_code_outside_diff_to_prove_impact,
         reread_truncated_output_in_parts_or_disclose_uncovered_scope,
         select_applicable_review_lenses_and_depth_from_actual_changes]
  MUST_NOT: [unrelated_preexisting_issues_as_new_findings,
             mandatory_full_checklist_or_finding_per_dimension]

RULE @plan_compliance:
  WHEN: development_plan_provided
  MUST: [read_requested_plan_version_and_necessary_references,
         extract_current_task_or_milestone_promises_requirement_and_acceptance_ids_and_exclusions,
         verify_actual_consequences_of_omissions_deviations_and_scope_expansion,
         treat_plan_as_contract_material_to_verify,
         require_only_current_scope_commitments,
         "用户明确限定里程碑或其他局部范围时只评所选范围，说明未核对整份计划，不宣称整份计划完成",
         list_unclear_scope_as_pending_and_continue_independent_code_review]
  MUST_NOT: [author_completion_claim_as_code_evidence,
             report_future_milestone_work_as_current_defect,
             modify_plan_or_turn_code_review_into_plan_architecture_review]

RULE @plan_completion_gate:
  WHEN: "开发计划确定审查对象，且用户未限定里程碑、commit/range、问题 ID 或文件子集；计划模式自动推导的修复差异不是范围限制"
  MUST: ["读取计划当前范围的全部里程碑、退出条件、实施进度、完成记录及其链接证据，不只核对登记提交涉及的里程碑",
         "逐项核对所有必需交付与计划规定的验证门槛；有进度表时完成记录覆盖全部里程碑且 n/N 与状态一致，有提交列或最终提交约定时每个已完成行有可解析且当前分支可达的 SHA，无待提交",
         "核对相关证据是否覆盖计划版本与当前目标；能在评审边界内补齐的缺口仍按 @evidence_ownership 本轮补证",
         "在计划符合性中明确整份计划是否全部完成，列出未完成、阻塞、待提交、未核实项及对应里程碑；确认全部完成才能给整份计划通过验收",
         "未全部完成或经本轮取证仍无法确认时，当前 diff 仍照常评审；没有其他须改项则判需补证，这些剩余工作归计划后续实施，不派 apply-code-review 空跑"]
  MUST_NOT: ["以进度 n/N、已完成自述、代码存在、空 findings、测试通过或本次评审报告替代计划要求的实现与验收证据",
             "把后续里程碑当当前代码缺陷，或因计划未完成跳过当前 diff 的正确性与安全审查",
             "把本次代码评审、可选 UI 验收或 PRD 差异核查倒填成计划自身未规定的完成前置"]

RULE @known_gaps_first_round:
  WHEN: "对开发计划做初审"
  MUST: |
    看代码前先通读计划与所审里程碑记录，把其中承认的不足（已知、自称已接受、延期、
    未验、待确认）一次找全，逐条核对有没有用户确认：以用户的答复或用户确认过的文档
    为准，记录里自称「已接受」不算。用户已确认的不再报；没有确认的本轮处理完：
    是缺陷的按报告合同定级，P3 合并成一条简表；缺证的本轮取证，计划允许记为未验的
    照计划处理；要用户选择的用提问工具一次问清。根因在外部系统的写明归属，
    不派给 apply-code-review。
  MUST_NOT: "把记录里已经写着的不足留到复审才提出"

RULE @without_plan:
  WHEN: no_development_plan_provided
  MUST: review_using_user_requirements_existing_contracts_and_call_chains

RULE @reviewer_assignment:
  MUST: current_agent_reviews_by_default

RULE @requested_parallel_review:
  WHEN: user_or_applicable_repository_rules_require_parallel_reviewers
  MUST: [same_baseline_and_explicit_read_only_scope_for_each_reviewer,
         complementary_behavior_chains_or_risk_dimensions,
         main_agent_rechecks_raw_evidence_deduplicates_and_alone_writes_report]
  MUST_NOT: [majority_opinion_as_evidence, fabricated_independent_review]
```

## 3. 验证候选问题

```formal
RULE @new_finding_admission:
  WHEN: candidate_enters_current_round_new_findings
  MUST: [introduced_or_actually_activated_by_reviewed_change,
         explain_baseline_to_target_behavior_difference,
         prove_causal_chain_when_change_makes_old_code_newly_reachable,
         concrete_reachable_input_or_state_and_failure_behavior,
         identify_affected_caller_or_contract_and_minimal_repair_direction,
         material_correctness_security_performance_or_maintainability_impact,
         repair_expectation_matches_actual_repository_standards,
         directly_read_target_code_and_relevant_requirements_or_rules,
         verify_explicit_behavior_changes_against_promised_contracts,
         use_minimal_reproduction_when_needed]
  MUST_NOT: [vague_possible_cross_module_impact,
             pure_style_personal_preference_unrelated_refactor_or_speculative_defense,
             rely_on_unexpressed_author_intent,
             intentional_behavior_change_alone_as_bug]
  # 旧问题按复审表独立核对。@change_burden 的问题没有失败输入，以其不必要性依据代替。

RULE @existing_capability_regression:
  WHEN: "所审变更把已有产品接入平台、迁移或换运行形态，或计划含已有功能去留表"
  MUST: ["从基线列出被删除、不再渲染或被新模块取代的用户功能与主要视图，逐项核对依据：去留表、PRD 例外、平台约束或用户确认",
         "计划写保留的，从新入口追到实际渲染的组件，确认现有视图仍在使用",
         "确有依据的替换，对照旧实现核对操作、状态、批量与恢复能力是否仍在",
         "无依据的删除或重写、替代版缺少旧版能力，按受影响的用户任务定级；修复方向优先为恢复基线实现，只替换受限的依赖",
         "旧实现可从基线读到时引用其具体位置，说明用户原来能做什么、现在不能做什么"]
  MUST_NOT: ["以新实现可用、测试通过、共享了图标或工具函数，或符合计划的笼统描述认定已保留",
             "把没有用户依据的功能减少当作有意变更放过",
             "凭源码判断视觉优劣；画面对比交 review-ui",
             "要求恢复已确认删除或平台已接管的功能"]

RULE @fr_before_nfr:
  MUST: [functional_correctness_and_promised_behavior_before_nfr,
         "用户或计划未明确要求的性能、资源、可用性、可观测性、可维护性等 NFR 按常规工程判断：真实规模下有可证实后果、且有开销相近的更优写法时按一般缺陷定级",
         "NFR 问题造成功能失败（如真实规模下超时、内存耗尽、泄漏致不可用）时按功能缺陷定级"]
  MUST_NOT: [downgrade_security_authorization_tenant_isolation_or_data_correctness_defects_as_nfr,
             "为这类 NFR 要求基准测试、性能基线、专项验证或系统性优化，或因缺少这些报问题"]

RULE @existing_protection:
  MUST: check_existing_validation_types_upstream_filters_transactions_and_compensation
  MUST_NOT: infer_failure_only_from_missing_local_try_catch_null_check_or_cache

RULE @verification_execution:
  WHEN: validating_review_candidate
  MUST: [choose_existing_tests_type_checks_or_minimal_experiments_relevant_to_behavior,
         read_commands_and_configuration_before_execution,
         use_isolated_temporary_directory_for_written_reproductions,
         record_command_tested_version_actual_result_and_limits,
         mark_passed_only_after_actual_execution]
  MUST_NOT: [automatic_fixes_snapshot_updates_migrations_or_deployments,
             access_real_business_data,
             add_tests_or_repairs_to_target_repository,
             mandatory_unrelated_full_test_suite,
             test_pass_replaces_requirement_check]
  ON_UNMET: retain_sufficient_static_evidence_or_list_unverified_item

RULE @real_use_evidence:
  WHEN: reviewed_change_alters_user_visible_behavior
  MUST: ["沿用户实际入口核对本次改变的主路径：优先运行计划的场景 E2E 或真实使用验收，或按公开文档走一遍；不能运行时核对当前版本的已有证据并标明来源",
         "判断用户实际得到的结果，不只看退出码、回执或测试断言；静态推演、局部测试与真实入口证据分开记录",
         "实现记录或计划中已知的用户可见问题，既未修复也未经用户确认延期的，按本期缺陷报告",
         "主路径的当前版本真实入口证据按 @evidence_ownership 在本轮取得；仍缺时列待核实，不判通过验收",
         =>[plan_defines_acceptance_paths, "以验收路径为主路径：核对收口记录中每条都由没有参与开发的 agent 在真实后端走通、卡点已修复或经用户接受；初审亲自重走最关键的一条，其余沿用走查记录。走查后代码有改动的，只重走受影响的路径，复审同样如此"],
         =>[acceptance_path_blocked, "按本期缺陷报告，至少 P1"],
         "走查记录以‘设计如此’或补一句文档关闭卡点、又没有用户接受记录的，按本期缺陷报告"]
  MUST_NOT: ["以测试全过或覆盖率作为产品能用的依据",
             "把新增局部测试当作真实入口证据缺口的修复方向"]

RULE @evidence_ownership:
  MUST: ["补证是本轮评审的工作：结论依赖而尚缺的证据，评审边界内能取得的，本轮取得后再裁定，包括运行计划登记的检查与验收步骤、沿真实入口走查、在临时目录或隔离环境用测试数据构造所需状态；上轮待核实项同样先自行取证",
         "现有环境运行的不是被审版本时，能按仓库既有方式另起被审版本的隔离实例就用它取证，不替换共享或正在运行的环境",
         "只有实际尝试后仍受阻的缺口才列待核实，写明已尝试动作、受阻原因、执行者、补证动作与完成条件",
         "执行者按受阻原因确定：需写入目标仓、换装验收环境或其他超出评审边界但 agent 可执行的，归 apply-code-review；只有用户或外部方能提供的权限、凭据、资料或决定，归用户并写明所需输入；计划自身未完成或阻塞的里程碑，归计划后续实施"]
  MUST_NOT: ["把评审边界内可执行的验证留给下一步或用户",
             "没有执行者的待核实项"]

RULE @change_burden:
  WHEN: reviewed_change_adds_changes_or_obsoletes_defenses_tests_or_comments
  MUST: ["不必要的防御、测试与注释同缺陷一样是评审对象：逐项核对本次新增、改动或因本次变更而失效的部分，修复方向是删除或并入已有场景，并列出要删的具体对象与应保留的部分",
         "过度防御：对类型、上游校验、全部调用方或框架已保证的内部值重复检查，为不可达状态写分支、兜底或重试，未被要求的兼容层、开关与配置。须指出使它不可达或无人使用的保证；会吞掉错误的兜底随它掩盖的后果定级",
         "不必要的测试：只为上述防御而写，断言常量、语言、框架或第三方库自身的行为，绑定内部结构或调用次序，为本方代码新造 fixture 或内存替身，重复已有测试或场景 E2E 覆盖的行为，对同一等价类逐值枚举。依据是删掉它之后，没有哪种现实会犯的错误变得无人发现；把缺陷写成预期或例外的测试随被掩盖的缺陷定级",
         "不必要的注释：复述代码，记录修改过程或评审往来，被注释掉的代码，以及因本次变更而与实际行为矛盾的注释与文档字符串；后者不在 diff 内也算本次引入",
         "定级看后果不看类别：会让后续开发或调用方照着做错的矛盾注释与文档，冗余占本次增量的主要部分，或有证据拖慢相关检查的，P2；零星且不误导的 P3",
         "同根因合并为一条，不逐个分支、测试或注释报告；测试增量远超实现增量是调查线索"]
  MUST_NOT: ["按固定行数、比例或数量判错",
             "把系统边界对用户输入、外部接口、文件与配置的校验当作过度防御",
             "要求删减用户、计划、仓库规则明确要求的，或保护高后果路径、关键边界与真实回归的防御和测试",
             "要求删除说明原因、约束或非显然逻辑的注释，以及仓库约定要求的接口文档",
             "指不出不必要性依据时凭观感报告",
             "把与本次变更无关的存量冗余列为本轮新增问题",
             "以补充防御、测试或注释作为任何问题的默认修复方向"]

RULE @historical_verification:
  WHEN: reviewing_historical_commit_or_range
  MUST: [run_verification_on_corresponding_target_snapshot,
         compare_baseline_when_needed_to_distinguish_existing_and_new_failures]
  MUST_NOT: current_checkout_test_proves_another_commit

RULE @external_and_domain_evidence:
  MUST: [consult_and_cite_version_matched_official_material_when_local_evidence_cannot_confirm_external_contract,
         disclose_evidence_gap_when_material_unavailable,
         state_actual_data_scale_or_complexity_for_performance_issue,
         state_input_control_and_reachable_path_for_security_issue]
  MUST_NOT: pattern_match_alone_as_vulnerability_conclusion

RULE @candidate_countercheck:
  MUST: [seek_counterevidence_for_each_candidate,
         merge_duplicates_by_root_cause_and_repair_action,
         retain_all_independent_valid_issues,
         move_insufficiently_evidenced_candidates_to_unverified_items]
  MUST_NOT: [finding_quota, keep_only_most_severe_few, uncertain_issue_disguised_as_p3]
```

## 4. 裁定、落盘与交付

```formal
RULE @finding_presentation:
  MUST: [follow_report_contract_short_precise_location_single_paragraph_p0_to_p3_and_confidence,
         new_finding_primary_location_overlaps_reviewed_diff,
         allow_old_issue_recheck_and_supporting_evidence_outside_diff,
         cite_applicable_rule_file_and_minimal_line_range_when_material_to_conclusion]

RULE @snapshot_consistency:
  MUST: [recheck_coverage_checklist_and_version_changes,
         recheck_affected_conclusions_when_relevant_files_or_plan_change,
         retain_snapshot_version_and_gaps_when_changes_cannot_converge]
  MUST_NOT: new_report_file_becomes_current_review_input

RULE @complete_report:
  MUST: [review_object_before_findings,
         confirmed_findings_unverified_items_coverage_and_verification,
         plan_compliance_only_when_plan_provided,
         overall_conclusion_and_repair_order,
         acceptance_verdict_on_first_line_of_overall_conclusion]
  # 正确性结论默认使用原词；inconclusive 是本 skill 的证据不足扩展。
  MUST_NOT: claim_inconclusive_is_native_codex_json_value

RULE @report_persistence:
  UNLESS: user_explicitly_requests_chat_only_or_no_file
  MUST: [write_complete_markdown_report_even_with_empty_findings_or_insufficient_verification,
         reread_actual_report_for_findings_evidence_baseline_limits_and_conclusion,
         link_actual_existing_file]
  ON_UNMET: [state_report_not_saved_and_reason_and_target_path,
             deliver_complete_report_in_chat,
             do_not_claim_successful_save]

OUTPUT:
  FORMAT: markdown
  STYLE: follow_user_language
  SECTIONS: [acceptance_verdict, report_link, overall_conclusion,
             important_findings_or_limits, copyable_next_step_commands]
  correctness_values: ["patch is correct", "patch is incorrect", inconclusive]
  verdict_source: references/report-contract.md

REVIEW:
  CHECK: [@new_finding_admission, @existing_capability_regression, @fr_before_nfr, @change_burden, @evidence_ownership, @plan_completion_gate, @known_gaps_first_round, @recheck_coverage, @p2_only_decision, @snapshot_consistency,
          @complete_report, @report_persistence, @execution_status]
  ALSO: [coverage_disclosure, evidence_traceability, actual_report_links]
  EXPOSE: on_issue
```

## 5. 验收判定与下一步

```formal
RULE @acceptance_continuation:
  MUST: [code_review_as_acceptance_gate_after_plan_implementation,
         review_repair_recheck_continuation_until_pass_or_explicit_user_waiver,
         final_reply_starts_with_contract_acceptance_verdict,
         next_step_commands_use_current_client_skill_syntax_and_actual_paths]
  MUST_NOT: automatically_start_repairs_rechecks_ui_acceptance_or_prd_gap_review

RULE @recheck_command:
  WHEN: "报告或回复给出复审命令"
  MUST: |
    复审沿用本轮验收范围。整份计划用 review-code <计划路径>，由计划模式定位上轮报告
    并推导修复差异；不要把 SHA、上轮目标..HEAD 或待修问题 ID 拼进命令，那会把
    下轮限定为局部评审。局部评审保留用户指定的范围。

RULE @needs_changes_next:
  WHEN: "验收判定为「需要修改」，且 @p2_only_decision 不适用"
  MUST: suggest_apply_code_review_with_current_report_then_review_code_recheck

RULE @p2_only_decision:
  WHEN: "修复效果复审判「需要修改」，没有 P0/P1、走不通的验收路径、待补证项或计划未完成项，剩余须改项全是 P2；已实现的行为不符合退出条件时按该缺陷的等级算，不算计划未完成项"
  MUST: |
    请用户决定是否继续，不默认再走一轮。逐条用一句话说明每个 P2 会让用户遇到什么、
    多容易碰到，以及修复是否要新增数据表、迁移或改接口约定，给出建议，再请用户选择：
    1. 修复后再复审：apply-code-review <本报告路径>，完成后 review-code；
    2. 修复后自验即可，不再复审；
    3. 本期放过，不修。
    选 2 或 3 按 @explicit_waiver 记录；选 2 时下一步给 apply-code-review <本报告路径>。
    有提问工具时用它提出；用户答复前判定保持「需要修改」。
  MUST_NOT: choose_for_user

RULE @passed_next:
  WHEN: "验收判定为「通过验收」或「用户豁免通过」"
  MUST: |
    附计划的局部评审在判定后紧接着写明仅通过的范围、未验收整份计划、执行状态未改。
    若整份计划仍在 In Review，另给整体验收入口 review-code <计划路径>，不要求重审已通过的局部。
    变更涉及界面且没有覆盖当前版本的 UI 验收通过时，可选 review-ui <计划路径>；
    计划来自 PRD 且 @plan_completion_gate 已确认整份计划完成时，可选
    review-prd-dev-gaps <计划路径>；
    都不适用时说明本次代码验收完成；仅 @plan_completion_gate 覆盖且确认
    整份计划全部完成时，才说明本计划代码验收完成。仍有 P3 时，可选
    apply-code-review <本报告路径>，处理后自验即可，不为 P3 再开一轮复审。

RULE @prd_origin:
  MUST: |
    计划是否来自 PRD，以计划顶部「需求来源」为准；旧计划没有该行时，
    账本来源明确指向 PRD 的也算。未附计划时不提示差异核查。

RULE @needs_evidence_next:
  WHEN: "验收判定为「需补证」"
  MUST: |
    报告与最终回复逐项列出剩余缺口：缺什么、已尝试动作与受阻原因、执行者、
    补证动作与完成条件。有归 apply-code-review 的缺口时，下一步给
    apply-code-review <本报告路径>，由它执行补证并处理补证暴露的缺陷，完成后
    review-code <计划路径或原范围> 复审；不因没有确认缺陷而说无需 apply，
    不把这些缺口交给用户。归用户的缺口写明需要提供或决定什么；
    归计划后续实施的指明里程碑与计划记录的继续动作。整份计划未完成时，
    列出未完成里程碑、退出条件或最终提交要求；这些事项不交给 apply-code-review，
    只有同轮另有归它的缺陷或补证项时才建议 apply-code-review。

RULE @explicit_waiver:
  WHEN: user_explicitly_waives_remaining_issues_for_current_period_at_invocation_or_after_review
  MUST: [append_contract_waiver_record_to_current_report_and_reread,
         "按 @execution_status 更新执行状态", give_passed_next_steps]
  MUST_NOT: waiver_described_as_repaired

RULE @execution_status:
  WHEN: "@plan_completion_gate 适用"
  MUST: |
    确定审查对象后、开始评审前，把计划顶部「执行状态」写为 In Review；
    报告落盘或豁免记录后，验收判定为「通过验收」或「用户豁免通过」写
    Review Passed，其他判定保持 In Review。值不变则不写。只改这一行，旧计划
    缺该行时在「计划状态」行后补一行；不提交，最终回复说明评审前后的值。
  MUST_NOT: ["局部评审时修改执行状态",
             "仅聊天或不写文件时修改计划"]
```

调用示例（自然语言参数，不要求专用解析器）：

```text
使用 $review-code goal/LOGIN.md
使用 $review-code 审查当前未提交变更。
使用 $review-code 审查未提交的 src/auth.ts 和 tests/auth.test.ts。
使用 $review-code 审查 commit abc1234，参考 docs/plan/login.md 的 M2。
使用 $review-code 审查 a1b2c3d..d4e5f6a，报告写到 docs/reviews/login.code-review.md。
使用 $review-code 审查相对 origin/main 的差异。
使用 $review-code 审查相对 main 的已提交差异，仅聊天输出。
```

## 项目状态回写

```formal
RULE @project_status:
  WHEN: repository_has_registered_ledger_or_existing_sdlc_protocol
  MUST: |
    交付原产物后读取仓内回写规则；默认协议为仓根 .xgent-ai/sdlc/protocol.md，
    兼容已有 docs/project-status/protocol.md。两套并存且未登记切换时先核对，不双写。
    按协议更新受影响对象当前状态与来源链接，必要时维护索引；v4 日常直接更新当前页，
    事件留存条件或旧版事件要求以仓内协议为准。只读／仅聊天／不保存要求优先；
    登记失败须说明，不影响如实交付已完成的原产物。
  MUST_NOT: [create_ledger_when_not_enabled, require_separately_installed_skill]

RULE @review_status_record:
  WHEN: project_status_writeback_allowed
  MUST: [independent_id_for_each_actual_review,
         exact_base_and_target_or_worktree_fingerprint_scope_conclusion_and_report_path,
         plan_association_only_from_actual_input_and_allow_no_plan,
         link_recheck_to_previous_round_and_preserve_old_conclusion]
  MUST_NOT: "将 patch is correct 登记为已验收、已合并或已发布"
```
