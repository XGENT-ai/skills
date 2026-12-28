---
name: review-ui
argument-hint: "[plan] [URL/route] [design/target image] [prior report] [recheck/rebaseline] [unit/scope] [threshold] [report path]"
description: "Review implemented UI/UX or recheck repairs; not for code review, fixes or new designs. Independently judge visual quality and unaided task completion from real evidence, reuse valid captures and report acceptance gaps."
disable-model-invocation: true
---

# review-ui · UI/UX 验收评审

按以下 ODC 声明完成 UI/UX 验收；列表逐项适用。引用路径相对本文件解析，按阶段读取：

- 定位循环、报告路径、计分、停滞和判定时读 [UI 验收报告合同](references/report-contract.md)。
- 定位或建立目标包、计算指纹及采集真实界面时读 [目标包与采集](references/target-and-capture.md)。
- 派发、复核、合并及确认评审时读 [独立评审](references/judge.md)。

```formal
INTENT:
  GOAL: judge_visual_design_and_user_experience
  SCOPE: one_acceptance_round_per_invocation
  SUCCESS: [actual_effects_grounded_verdict,
            whole_screen_design_judgment, actionable_gaps_by_root_cause,
            round_artifacts_saved_and_reread]
  NON_GOALS: [code_defect_review, ui_repairs, new_visual_direction,
              interaction_pattern_selection, design_md_maintenance]

RULE @round_continuity:
  MUST: [continue_same_rules_for_manual_invocations_and_goal_driven_rounds,
         resume_from_persisted_target_package_captures_raw_judgments_reports_and_repair_records,
         review_ui_and_apply_ui_review_continue_until_pass_stagnation_for_user_decision_or_explicit_waiver]
  MUST_NOT: main_agent_scores_own_ui_repairs

RULE @actual_effects_only:
  MUST: |
    分数、差距的开立与关闭、验收判定，依据真实运行产品的截图、操作和实测。
    按采集合同复用仍有效的历史证据与已通过结论，明确来源，不冒充本轮采集。
    代码与 diff 只用于定位入口、问题和影响范围，不能证明界面达标。
    新增、受影响或未关闭的问题用当前有效证据复核；缺证单元不造分，判「需补证」。
  MUST_NOT: imagined_effects_as_evidence

RULE @design_first:
  MUST: |
    每轮先判断整屏设计是否成立，再看用户体验、目标符合度与局部细节。
    即便功能正确、操作顺畅、完全还原，构图失衡或主体仍像把数据铺成纯文本的功能原型，
    任一成立就按 judge.md 独立判 P1，不等停滞。指出哪里值得保留、哪里必须重做以及如何看出改好了。
    复审先重新看整屏，再核销旧项；不能用修掉的细节代替设计改观。
  MUST_NOT: [functional_success_as_design_credit, require_usability_failure_for_visual_rejection]

RULE @unaided_usability:
  MUST: |
    验收目标用户能否靠界面做对，不只验收知道步骤的人能否做完。计划有验收路径时，
    以这些路径为待评任务，单元覆盖它们经过的界面。按目标用户已有知识，
    从范围内的真实起点检查发现入口、理解选择与后果、确认结果和出错恢复。
    待评任务由主 agent 实走或复用有效操作证据，独立评审按 judge.md 先看画面再核对记录，
    不依赖可选走查。对易混淆的入口，检查用户能否从名称和上下文预判各自结果，而非试错。
    已证实足以误导关键决策或造成明显困难的设计问题至少 P1；必要证据不足判需补证。
  MUST_NOT: [script_success_as_usability_proof, agent_walk_as_human_test]

RULE @functional_evidence:
  MUST: |
    任务能否真正办成，引用计划收口的走查记录或代码评审的重走结果，不在本轮重复证明。
    真实授权、跨账号或跨租户写入等功能证据缺口列入报告并移交 review-code，不因此判本轮需补证。
    没有这类记录时，主 agent 在真实后端把主任务走通一次；走不通的至少 P1。
    拦截或替换响应只用于到达加载、空、错误等难以触发的状态，不能证明任务可用。
  MUST_NOT: replaced_responses_as_proof_task_works

RULE @review_boundary:
  MUST: [product_code_plan_and_historical_reports_read_only,
         discover_target_startup_accounts_design_rules_and_capture_tools_at_runtime,
         follow_user_language]
  MUST_NOT: [ui_repairs, commits, plan_progress_updates]

RULE @applicability:
  MUST: |
    用于可运行界面的验收：计划实施并通过代码评审后可选的 UI 验收、修复复审，
    或用户给出页面与目标图／规范的单次验收。
    功能正确性与代码缺陷归 review-code；这里只实走体验、记录可见阻断，不重复业务回归。
    本技能可以否定现有设计；修复差距用 apply-ui-review；另寻视觉方向用 design-reference；
    交互方案选型用 ui-pattern-research；维护 DESIGN.md 用 design-md。

RULE @tool_independence:
  MUST: complete_review_using_target_package_real_evidence_and_markdown_reports
  MUST_NOT: [block_review_due_to_absent_or_incompatible_independent_tools,
             bind_workflow_to_tool_versions_rule_versions_or_skill_document_hashes]

WORKFLOW @review_ui:
  DO: [read_applicable_rules_and_goal_sources,
       resolve_prefix_round_history_and_unmerged_errata,
       prepare_artifact_ignore_rules_before_services_and_version_record,
       locate_or_create_target_package_and_compute_fingerprint,
       resume_unfinished_round_or_allocate_next_report_round,
       plan_incremental_evidence_then_run_checks_and_capture_representative_states,
       dispatch_blind_ux_walk_for_units_with_main_flows_when_walker_detected,
       run_phoenix_critique_assistance_when_available,
       inspect_current_ui_before_prior_judgments,
       independently_recheck_and_score_allowed_evidence,
       save_raw_judgments_and_merged_judge_record,
       merge_page_checks_then_read_full_history_repairs_and_threshold,
       adjudicate_with_required_confirmation_and_contract_rules,
       save_and_reread_round_report_and_links,
       stop_owned_temporary_services_and_check_artifact_ignores,
       write_registered_project_status_after_primary_artifact_delivery_when_allowed,
       deliver_verdict_scores_gaps_captures_and_next_step_commands]
  OUTPUT: ui_acceptance_round_report
```

## 本地产物与 Git 忽略

```formal
RULE @artifact_locations:
  MUST: |
    确定前缀后、启动临时服务或记录被测版本前，
    检查目标仓忽略规则。截图放 <前缀>.ui-captures/r<n>/，控制台、失败请求、
    临时服务及检查日志集中放本轮 logs/ 子目录。
  MUST_NOT: [move_delete_or_overwrite_historical_artifacts]

RULE @artifact_ignore_rules:
  UNLESS: user_requires_read_only_no_persistence_or_no_configuration_changes_or_target_is_not_git_repository
  MUST: [read_existing_target_gitignore_or_create_when_absent,
         minimally_append_only_uncovered_cycle_capture_and_log_paths,
         reuse_existing_covering_rules,
         add_other_current_round_log_paths_only_when_actually_used,
         default_ignore_captures_and_runtime_logs_unless_repository_requires_evidence_commits]
  MUST_NOT: |
    全仓 *.png、*.log 或忽略整个 .ui-captures/；
    忽略目标图、目标包、报告、修复记录、capture.md或 judge.md。
  # 前缀 docs/reviews/orders 的规则示例：
  # /docs/reviews/orders.ui-captures/**/*.png
  # /docs/reviews/orders.ui-captures/**/*.log
  # /docs/reviews/orders.ui-captures/**/logs/

RULE @artifact_ignore_verification:
  WHEN: target_is_git_repository
  MUST: |
    用 git check-ignore -v -- <实际产物路径> 验证命中；
    结束前用 git status --short --untracked-files=all 核对新增截图和日志。
    已跟踪的产物只说明路径，不自行移出索引。

RULE @artifact_ignore_skip:
  WHEN: user_requires_read_only_no_persistence_or_no_configuration_changes_or_target_is_not_git_repository
  MUST: disclose_why_gitignore_was_not_written
```

## 1. 锚定对象与目标包

```formal
RULE @goal_sources:
  MUST: [read_applicable_repository_rules,
         read_project_design_md_or_theme_rules_and_linked_designs]

RULE @plan_goal_sources:
  WHEN: development_plan_provided
  MUST: [read_frontend_interaction_real_environment_ui_verification_and_milestone_acceptance_sections,
         follow_requirement_source_to_prd_ui_requirements_and_uat,
         read_designs_linked_by_plan_or_prd]

RULE @existing_product_target:
  WHEN: "所验界面来自把已有产品接入平台、迁移或换运行形态，且用户未要求重做"
  MUST: "按目标包合同「改造已有产品」取原版同一任务画面作期望；取不到时相关单元判需补证"
  MUST_NOT: "用改造后的界面或新写的规范反推原版期望"

RULE @single_acceptance:
  WHEN: only_url_or_route_and_target_image_provided
  MUST: single_acceptance_review

RULE @round_identity:
  MUST: |
    按报告合同命名，依据已有最大轮次确定本轮；未结束轮次续接原记录，
    不自行加一。已有本循环报告即为复审。
    每个单元的上一轮，是最近一次覆盖它且有评审结论的轮次；
    覆盖了但没有评审结论的轮次（如全部缺证封存）不算。

RULE @target_baseline:
  MUST: [locate_or_create_target_package_using_target_and_capture_reference,
         compute_target_fingerprint,
         compare_with_previous_capture_md_fingerprint,
         restart_historical_best_stagnation_and_refactor_tracking_on_changed_fingerprint]
  # 期望或目标图改变即重建基线；只改「采集」节不影响指纹。

RULE @target_freeze:
  MUST: [after_target_established_change_only_capture_section_and_record_change,
         target_image_and_spec_conflicts_as_pending_user_decisions,
         unit_without_target_image_or_spec_as_needs_evidence,
         continue_review_of_independent_units]
  MUST_NOT: rewrite_established_expectations_during_review
```

## 2. 增量取证与截图复用

```formal
RULE @tested_environment:
  WHEN: new_live_checks_or_captures_required
  MUST: [start_or_connect_environment_using_target_package,
         record_head_and_dirty_fingerprint_or_build_id_and_access_address,
         confirm_current_code_is_running_instead_of_stale_build,
         run_owned_temporary_services_in_background_and_record_stop_method,
         stop_owned_temporary_services_before_finish,
         use_only_test_accounts_and_seed_data]
  MUST_NOT: [writes_to_real_business_data, destructive_operations]

RULE @capture_coverage:
  MUST: [cover_target_requirements_with_current_checks_representative_images_and_valid_history,
         recapture_only_affected_states_under_same_conditions,
         share_one_image_across_gaps_in_the_same_page_state,
         map_each_requirement_to_evidence_or_explicit_missing_reason,
         honor_user_limited_scope_and_mark_other_cells_unreviewed]
  MUST_NOT: cherry_pick_flattering_angles_or_data

RULE @evidence_before_judging:
  MUST: |
    派独立评审前先对照验收矩阵列出缺证项，并在本轮补齐：启动环境、准备账号与数据、
    换采集方式。评审提出看不清或缺材料的，当轮补采后重评。只有实际尝试后仍受阻的
    才写成需补证，不把自己能取得的证据留给下一轮。

RULE @layout_evidence:
  MUST: |
    按采集合同「空间关系实测」检查首轮及受影响布局，按实际容器和结构选取无遮挡代表帧。
    独立评审按 judge.md 先逐区观察，再读旧结论；主 agent 的实测与判读只进裁定。
    两项均不依赖 Phoenix；无横溢或扫描无命中不能代替。

RULE @copy_audience:
  MUST: |
    按采集合同「主 agent 例行 UI 检查」逐屏核对说明文字写给谁，排查开发、设计与交付说明混入产品。
    报告按单元列出实际检查的状态与发现，独评另按自身材料判断，同一问题只登记一次。

RULE @capture_authenticity:
  MUST: [real_product_provenance_for_each_image_with_explicit_source_round,
         follow_target_and_capture_authenticity_contract,
         treat_nonconforming_images_as_missing]
  MUST_NOT: [design_image_as_capture, old_image_as_current_capture,
             review_only_mock_page_as_product_capture]

RULE @interaction_capture:
  MUST: [actually_execute_interaction_steps,
         capture_only_visually_distinct_key_transitions_including_required_focus_states,
         record_only_executed_actions_and_observed_results,
         save_console_logs_and_failed_requests_for_adjudication]
  MUST_NOT: expected_or_code_inferred_results_as_operation_records

RULE @unreachable_state:
  WHEN: required_state_unreachable
  MUST: [check_prerequisites_before_dependent_steps,
         try_applicable_existing_seed_mock_or_route_interception_once_per_unchanged_blocker,
         stop_blocked_capture_and_record_reason_action_and_resume_condition]
  MUST_NOT: similar_state_substituted_for_required_state

RULE @phoenix_capture:
  WHEN: phoenix_ui_capture_detected_and_unit_reachable_by_its_steps
  MUST: |
    按 target-and-capture.md「用 Phoenix 取证命令采集（可选）」采集该单元：命名模板按本 skill 的命名合同生成后传入，
    capture.md 的出处从取证报告抄录；报告标无效的图按没采到处理；控制台、失败请求、横向溢出与页面规则发现
    只供主 agent 的机器检查与可选 critique 辅助审查，不进独立评审材料；
    主 agent 仍逐张开图核对。命令不适用的单元用现有采集方式。
  MUST_NOT: [capture_self_check_as_main_agent_image_check, capture_findings_in_judge_materials]

RULE @blind_ux_walk:
  WHEN: phoenix_ux_walker_detected_and_unit_has_main_flow
  MUST: |
    采集之后、独立评审之外按 target-and-capture.md「盲测走查（可选）」为该单元派出 phoenix-ui-ux-walker，
    报告存本轮目录；可复现的卡住、走错由主 agent 定级，以来源「盲测走查」列入差距，犹豫列为建议。
  MUST_NOT: walk_materials_in_judge_materials

RULE @phoenix_critique_assist:
  WHEN: phoenix_ui_critique_detected
  MUST: |
    采集之后、独立评审之外按 target-and-capture.md「Phoenix critique 辅助审查（可选）」执行。
    保存辅助原文；主 agent 用当前真实界面逐项核实候选问题，按证据类型登记来源。
  MUST_NOT: [critique_scores_as_review_ui_scores_or_gate_results,
             critique_as_independent_or_confirmation_judge,
             critique_materials_in_judge_materials,
             critique_questions_or_recommended_actions_as_acceptance_steps]

RULE @capture_record:
  MUST: [save_tested_version_target_fingerprint_conditions_cell_mapping_provenance_and_missing_cells,
         write_and_reread_capture_md,
         supplementary_capture_appends_attempt]
  MUST_NOT: overwrite_original_images_or_old_records
```

## 3. 独立评审

```formal
RULE @independent_judge:
  MUST: [fresh_context_read_only_nondelegating_subagent_each_round_unless_fallback_required,
         dispatch_and_recheck_using_judge_reference,
         give_task_from_target_then_frames_before_records,
         restrict_materials_to_judge_allowlist,
         defer_prior_judgments_and_comparisons_until_current_observations,
         judge_opens_only_listed_materials]
  MUST_NOT: |
    向评审提供代码、diff、提交说明、修复记录、修复者自述、完整报告、
    机器检查结果、盲测走查材料、Phoenix critique 辅助材料或门槛分。

RULE @judge_grouping_and_supplement:
  MUST: [default_one_judge_for_units_requiring_review,
         use_temporary_ids_for_new_gaps_then_main_agent_assigns_unified_ids,
         recapture_cells_reported_unreadable_then_fresh_judge_reassesses_affected_units,
         retain_lower_total_score_for_reassessed_unit]

RULE @single_context_fallback:
  WHEN: subagent_unavailable_or_judge_cannot_open_images
  MUST: |
    当前对话未参与此界面实现或修复时，主 agent 可以评审：评审前只读目标包、
    本轮有效截图与 capture.md，记录独立观察后再查上一轮 judge.md 与必要对照图；
    先保存本轮 judge.md 再做裁定阶段工作，已接触旧结论时如实注明，
    报告注明「单上下文评审」。
    当前对话参与过实现或修复时，不在本对话打分，给出新对话运行本技能的命令。

RULE @judge_integrity:
  MUST: [append_only_fact_check_note_under_disputed_gap,
         leave_dispute_for_repairer_verification_and_next_round_judge_recheck]
  MUST_NOT: [main_agent_changes_scores_deletes_gaps_or_changes_gate_items,
             replace_judge_or_rejudge_due_to_disagreement]

RULE @confirmation_judge:
  WHEN: user_requests_confirmation_or_specific_material_fact_requires_independent_confirmation
  MUST: [dispatch_another_fresh_judge_with_same_material_batch,
         keep_lower_total_judge_entire_four_dimension_score_group_and_reasons_per_unit,
         union_gaps_from_all_judges]
  MUST_NOT: [automatic_confirmation_due_only_to_score_margin,
             splice_dimension_scores_from_different_judges]
```

## 4. 裁定与落盘

```formal
RULE @judgment_persistence:
  MUST: [save_each_judge_raw_output_and_merged_judge_md_before_adjudication_stage]

RULE @runtime_checks:
  MUST: [run_deterministic_checks_before_capture_and_keep_results_out_of_visual_judge_materials,
         check_only_affected_conditions_and_open_gaps_using_runtime_measurements_and_real_keyboard,
         read_previous_full_report_and_each_round_repair_records_after_judgment]
  MUST_NOT: code_or_stylesheet_inference_as_machine_check_result
  # 推断只提示去哪里补拍或实测。
  repair_record_location: "计划记录目录中含「UI 验收修复」节的记录；无计划时 <前缀>.ui-review.applied.md"

RULE @threshold:
  MUST: [current_user_threshold_first_then_previous_report_threshold_then_default_8_of_10,
         determine_after_judgment_without_disclosing_to_judge]

RULE @adjudication:
  MUST: [main_agent_rechecks_open_or_affected_machine_and_main_agent_verified_gaps,
         reconcile_round_errata_per_report_contract,
         compute_round_score_gate_items_pending_decisions_and_stagnation_using_report_contract,
         derive_acceptance_verdict_using_report_contract]

RULE @round_report:
  MUST: [write_report_using_contract,
         reread_report_and_links_for_verdict_scores_and_id_mappings]
  MUST_NOT: [overwrite_historical_reports, operation_exit_zero_as_acceptance_pass]
  ON_UNMET: [state_report_not_saved, deliver_verified_content_in_chat]

OUTPUT:
  FORMAT: markdown
  STYLE: follow_user_language
  SECTIONS: [acceptance_verdict, overall_design_judgment, score_trajectory, lowest_scoring_unit_and_key_gaps,
             latest_capture_locations, copyable_next_step_commands]
  verdict_source: references/report-contract.md

REVIEW:
  CHECK: [@actual_effects_only, @design_first, @unaided_usability, @functional_evidence, @evidence_before_judging, @tool_independence, @target_freeze,
          @capture_coverage, @layout_evidence, @copy_audience, @independent_judge, @judge_integrity,
          @confirmation_judge, @round_report, @next_step_commands, @needs_evidence_next]
  ALSO: [round_continuity, evidence_traceability, id_mapping_consistency,
         artifact_ignore_coverage]
  EXPOSE: on_issue
```

## 5. 验收判定与下一步

```formal
RULE @next_step_commands:
  MUST: [final_reply_starts_with_contract_acceptance_verdict,
         commands_use_current_client_skill_syntax_and_actual_paths,
         final_reply_includes_applicable_commands_even_if_already_in_report]
  MUST_NOT: automatically_start_repairs_code_recheck_or_prd_gap_review

RULE @first_target_confirmation:
  WHEN: first_round_just_created_target_package
  MUST: [list_expectation_sources_and_assumptions_for_user_confirmation,
         review_next_round_as_new_baseline_after_user_changes_expectations]

RULE @needs_changes_next:
  WHEN: "验收判定为「需要修改」"
  MUST: |
    给出 apply-ui-review <本报告路径>，修复后用本技能复审。
    有「停滞预警」时要求诊断相应范围，不强制重构；
    有「待裁定」时列出事项请用户决定，修复方先处理其余差距。

RULE @passed_next:
  WHEN: "验收判定为「通过验收」或「用户豁免通过」"
  MUST: |
    给最新截图，分列未关闭的 P2/P3 与不扣分建议，询问是否继续打磨；要打磨则 apply-ui-review <本报告路径> 后复审。
    不打磨时，如本轮循环的 UI 修复动到逻辑（状态与数据处理、请求、权限、校验、
    交互行为或共享组件接口；修复记录逐项标明，未标明时按 diff 判断），先
    review-code <计划路径> 复审这些改动；只改样式、文案或布局的不退回代码评审。
    之后计划来自 PRD 时可选
    review-prd-dev-gaps <计划路径>。

RULE @needs_decision_next:
  WHEN: "验收判定为「需用户裁定」"
  MUST: |
    列出停滞或待裁定事项、已尝试的做法、目标与当前截图对照，请用户选择：
    1. 接受整体现状，记为豁免通过；
    2. 接受某处偏差或修改期望，用户确认后改目标包，下一轮重建基线；
    3. 提供素材或方向，然后执行 apply-ui-review <本报告路径>。

RULE @needs_evidence_next:
  WHEN: "验收判定为「需补证」"
  MUST: |
    在报告及最终回复列出缺少的环境、账号、数据、工具、目标或交互证据，
    给出执行动作和完成条件；已在本轮尝试的动作及失败原因一并保留。
    下一步给 apply-ui-review <本报告路径>，由执行 agent 修复、补证并解除可处理的阻塞，
    完成后再 review-ui <计划路径或原范围> 独立复审，不默认把补证交给用户。
    若只缺独立评审/用户要求的确认评审且材料已齐，继续本技能，无需空跑 apply。
    若代码、证据和阻塞条件均未变化，续接已有记录，不新增轮次或建议原条件下重跑；
    已有材料尚未完成独立评审的，仍完成当前轮评审。
    确需用户权限、资料或决定时明确所需输入；不把缺证视为缺陷，
    不授权绕过待裁定事项。

RULE @explicit_waiver:
  WHEN: user_explicitly_accepts_current_overall_ui
  MUST: append_contract_waiver_record_and_reread
  MUST_NOT: waiver_described_as_resolved
```

调用示例：

```text
使用 $review-ui goal/LOGIN.md
使用 $review-ui goal/LOGIN.md，设计稿在 design/login/，门槛 8.5 分。
使用 $review-ui 验收 http://localhost:5173/orders，目标图 docs/design/orders.png。
使用 $review-ui goal/LOGIN.md，只复查 U2。
```

## 项目状态回写

```formal
RULE @project_status:
  WHEN: repository_has_registered_ledger_or_existing_sdlc_protocol
  MUST: |
    交付原产物后读取仓内回写规则；默认协议为仓根 .xgent-ai/sdlc/protocol.md，
    兼容已有 docs/project-status/protocol.md。两套并存且未登记切换时先核对，不双写。
    按协议更新受影响对象当前状态与来源链接，必要时维护索引；v4 日常直接更新当前页，
    事件留存条件或旧版事件要求以仓内协议为准。
    只读／仅聊天／不保存约束优先；
    登记失败须说明，不影响如实交付已完成的原产物。
  MUST_NOT: [create_ledger_when_not_enabled, require_separately_installed_skill]

RULE @review_status_record:
  WHEN: project_status_writeback_allowed
  MUST: [independent_id_for_each_actual_review,
         record_tested_version_target_fingerprint_scope_verdict_score_and_report_path,
         link_recheck_to_previous_round,
         "协议 review_type 没有 UI 类型时用 other，摘要注明「UI 验收评审」"]
  MUST_NOT: register_ui_acceptance_pass_as_merged_released_or_product_final_acceptance
```
