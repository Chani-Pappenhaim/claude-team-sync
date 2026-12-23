; Installs the team's window for the current user, without administrator rights.
#ifndef Version
  #error Build with "npm run package"
#endif
#ifndef Title
  #define Title "הצוות שלי"
  #define Id "7C0B5A52-3E0B-4B57-9C43-6E1D1F0A9B21"
  #define Output "TeamSync-Setup"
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
WelcomeLabel2=ההתקנה מוסיפה לקלוד קוד את תיאום הצוות: הודעות, משימות ועדכונים בין הבנות שעובדות על אותו פרויקט.%n%nבסיום ייפתח חלון בדפדפן, ושם מתחברים ל-Slack בלחיצה.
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

{ Looks in the usual folder too, because a program installed a moment ago is not in our search path yet. }
function Find(Name, UsualFolder: String): String;
begin
  Result := FileSearch(Name, GetEnv('PATH') + ';' + ExpandConstant(UsualFolder));
end;

function IsNodeReady: Boolean;
var
  Code: Integer;
begin
  Node := Find('node.exe', '{commonpf64}\nodejs');
  Result := (Node <> '') and Exec(Node, '-e "const [a,b]=process.versions.node.split(''.'').map(Number);process.exit(a>22||(a===22&&b>=19)?0:1)"', '', SW_HIDE, ewWaitUntilTerminated, Code) and (Code = 0);
end;

function IsReady(Name: String): Boolean;
begin
  if Name = 'Node.js' then
    Result := IsNodeReady
  else
    Result := Find('git.exe', '{commonpf64}\Git\cmd') <> '';
end;

{ Waits until a needed program is installed. Returns False when the person gives up. }
function Require(Name, Purpose, Address: String): Boolean;
var
  Code: Integer;
begin
  Result := IsReady(Name);
  while not Result do
  begin
    case SuppressibleTaskDialogMsgBox('חסרה תוכנה אחת: ' + Name, Purpose + #13#10#13#10 + 'אחרי שמתקינים אותה, חוזרים לכאן ולוחצים "כבר התקנתי".',
      mbInformation, MB_YESNOCANCEL, ['פתיחת דף ההורדה', 'כבר התקנתי'], 0, IDCANCEL) of
      IDYES: ShellExec('open', Address, '', '', SW_SHOWNORMAL, ewNoWait, Code);
      IDCANCEL: Exit;
    end;
    Result := IsReady(Name);
  end;
end;

function InitializeSetup: Boolean;
begin
  Result := Require('Node.js', 'התוסף צריך את Node.js בגרסה 22.19 ומעלה. זו התקנה רגילה, פעם אחת.', 'https://nodejs.org/en/download')
    and Require('Git', 'התוסף מזהה את הפרויקט המשותף בעזרת Git. זו התקנה רגילה, פעם אחת.', 'https://git-scm.com/download/win');
end;
