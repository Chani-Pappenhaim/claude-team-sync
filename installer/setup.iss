; Installs the team's window for the current user, without administrator rights.
#ifndef Version
  #error Build with "npm run package"
#endif
#ifndef Title
  #define Title "הצוות שלי"
  #define Id "7C0B5A52-3E0B-4B57-9C43-6E1D1F0A9B21"
  #define Output "TeamSync-Setup"
#endif
#ifndef Protocol
  #define Protocol "team-sync"
#endif
#define Panel "{app}\plugins\team-sync\dist\panel.mjs"

[Setup]
AppId={{{#Id}}
AppName={#Title}
AppVersion={#Version}
AppVerName={#Title} {#Version}
VersionInfoVersion={#Version}
DefaultDirName={%USERPROFILE}\.claude-team-sync\app
DisableDirPage=yes
DisableProgramGroupPage=yes
DisableReadyPage=yes
DisableWelcomePage=no
UsePreviousAppDir=no
PrivilegesRequired=lowest
ArchitecturesInstallIn64BitMode=x64compatible
WizardStyle=modern
SetupIconFile=team.ico
UninstallDisplayIcon={app}\team.ico
OutputDir=..\release
OutputBaseFilename={#Output}
SolidCompression=yes

[Languages]
Name: "he"; MessagesFile: "compiler:Languages\Hebrew.isl"

[Messages]
WelcomeLabel1=ברוכה הבאה לצוות
WelcomeLabel2=ההתקנה מוסיפה לקלוד קוד את תיאום הצוות: הודעות, משימות ועדכונים בין הבנות שעובדות על אותו פרויקט.%n%nפרטיות: השיחות שלך נשארות במחשב. רק מה שתאשרי נשלח לצוות דרך Slack.%n%nעדכונים: גרסאות חדשות יורדות מ-GitHub ומותקנות לבד, אם מותקן Git במחשב.%n%nבסיום ייפתח חלון בדפדפן, ושם מתחברים ל-Slack בלחיצה.
FinishedHeadingLabel=ההתקנה הסתיימה
FinishedLabel=נשאר רק להתחבר ל-Slack בחלון שייפתח. אפשר לפתוח אותו שוב בכל זמן מקיצור הדרך "{#Title}" בשולחן העבודה.
FinishedLabelNoIcons=נשאר רק להתחבר ל-Slack בחלון שייפתח.
ClickFinish=לחצי על "סיום" כדי לפתוח את החלון.

[InstallDelete]
Type: filesandordirs; Name: "{app}\plugins"

[Files]
Source: "..\.claude-plugin\*"; DestDir: "{app}\.claude-plugin"; Flags: recursesubdirs ignoreversion
Source: "..\plugins\*"; DestDir: "{app}\plugins"; Flags: recursesubdirs ignoreversion
Source: "team.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{userdesktop}\{#Title}"; Filename: "{code:NodeProgram}"; Parameters: """{#Panel}"""; IconFilename: "{app}\team.ico"; Flags: runminimized
Name: "{userprograms}\{#Title}"; Filename: "{code:NodeProgram}"; Parameters: """{#Panel}"""; IconFilename: "{app}\team.ico"; Flags: runminimized

; Lets the invitation page open the window.
[Registry]
Root: HKCU; Subkey: "Software\Classes\{#Protocol}"; ValueType: string; ValueData: "URL:{#Title}"; Flags: uninsdeletekey
Root: HKCU; Subkey: "Software\Classes\{#Protocol}"; ValueType: string; ValueName: "URL Protocol"; ValueData: ""
Root: HKCU; Subkey: "Software\Classes\{#Protocol}\shell\open\command"; ValueType: string; ValueData: """{code:NodeProgram}"" ""{#Panel}"" --invitation ""%1"""

[Run]
Filename: "{code:NodeProgram}"; Parameters: """{#Panel}"" --restart"; Description: "פתיחת החלון והתחברות ל-Slack"; Flags: postinstall nowait runhidden skipifsilent

[UninstallRun]
Filename: "{code:NodeProgram}"; Parameters: """{#Panel}"" --uninstall"; Flags: runhidden waituntilterminated; RunOnceId: "LeaveTeam"

[UninstallDelete]
Type: dirifempty; Name: "{app}\.."

[Code]
var
  Node: String;

function NodeProgram(Param: String): String;
begin
  Result := Node;
end;

function IsNodeReady: Boolean;
var
  Code: Integer;
begin
  { The usual folder too, because a program installed a moment ago is not in our search path yet. }
  Node := FileSearch('node.exe', GetEnv('PATH') + ';' + ExpandConstant('{commonpf64}\nodejs'));
  Result := (Node <> '') and Exec(Node, '-e "const [a,b]=process.versions.node.split(''.'').map(Number);process.exit(a>22||(a===22&&b>=19)?0:1)"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

{ Waits until Node.js is installed. Ends when the person gives up. }
function InitializeSetup: Boolean;
var
  Code: Integer;
begin
  Result := IsNodeReady;
  while not Result do
  begin
    case SuppressibleTaskDialogMsgBox('חסרה תוכנה אחת: Node.js', 'התוסף צריך את Node.js בגרסה 22.19 ומעלה. זו התקנה רגילה, פעם אחת.' + #13#10#13#10 + 'אחרי שמתקינים אותה, חוזרים לכאן ולוחצים "כבר התקנתי".',
      mbInformation, MB_YESNOCANCEL, ['פתיחת דף ההורדה', 'כבר התקנתי'], 0, IDCANCEL) of
      IDYES: ShellExec('open', 'https://nodejs.org/en/download', '', '', SW_SHOWNORMAL, ewNoWait, Code);
      IDCANCEL: Exit;
    end;
    Result := IsNodeReady;
  end;
end;
