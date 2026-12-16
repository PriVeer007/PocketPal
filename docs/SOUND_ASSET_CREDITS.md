# PocketPal Sound Asset Credits

PocketPal uses selected, unchanged Ogg Vorbis assets from Kenney's
**Interface Sounds** pack. The source catalog is
<https://github.com/hipdiscovery/Free-Sound-Effects> and the original source is
<https://kenney.nl/assets/interface-sounds>.

## License evidence

- License: CC0-1.0 Universal
- License URL: <https://creativecommons.org/publicdomain/zero/1.0/>
- Catalog evidence: <https://github.com/hipdiscovery/Free-Sound-Effects/blob/master/licenses/kenney-interface.txt>
- Provenance evidence: <https://github.com/hipdiscovery/Free-Sound-Effects/blob/master/docs/kenney-interface-review.json>
- Attribution: appreciated but not required
- Modifications: none; files are the original catalog bytes

## Event mapping

| Asset | Intended event |
|---|---|
| `ui_press.ogg` | Tick 004; press |
| `ui_select.ogg` | Toggle 004; selection |
| `navigation_transition.ogg` | Back 001; navigation |
| `transaction_expense.ogg` | Drop 001; expense committed |
| `transaction_income.ogg` | Glass 001; income committed |
| `savings_allocate.ogg` | Glass 003; savings allocated and goal milestones |
| `savings_withdraw.ogg` | Back 002; savings withdrawn |
| `goal_complete.ogg` | Confirmation 002; goal complete |
| `budget_warning.ogg` | Error 002; budget warning |
| `success.ogg` | Confirmation 001; important confirmations, backup complete, and restore complete |
| `error.ogg` | Error 001; errors and exhausted-budget alerts |
| `delete.ogg` | Close 001; delete |
| `undo.ogg` | Back 003; undo |

Each original file is available at
`https://github.com/hipdiscovery/Free-Sound-Effects/blob/master/audio/kenney-interface/<original filename>`
and is hosted in PocketPal unchanged; PocketPal's filenames are semantic aliases. All 13 local files were compared against the corresponding source files by SHA-256 and matched exactly. No new or replacement audio assets were introduced for the additional event mappings.
