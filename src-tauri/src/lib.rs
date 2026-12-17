//! Casca desktop do ZendeX Editor (Tauri 2).
//!
//! Responsabilidades do lado Rust — só o que o front não pode fazer:
//! - receber o arquivo da associação de extensões / linha de comando e
//!   entregá-lo ao front quando ele estiver pronto (`take_pending_file`);
//! - instância única: abrir outro documento com o app já rodando foca a
//!   janela existente e pede a abertura pelo evento `zendex://open-file`;
//! - arrastar-e-soltar um documento na janela emite o mesmo evento;
//! - liberar no escopo do plugin fs **somente** o caminho validado que o
//!   usuário mandou abrir (associação, segunda instância ou arrastar).
//!   Arquivos escolhidos no diálogo nativo já entram no escopo da sessão
//!   pelo próprio plugin de diálogo. Não há escopo amplo liberado.
//!
//! Abrir/salvar em si é feito pelo front com os plugins dialog + fs
//! (ver `src/lib/desktop.ts`).

use std::path::{Path, PathBuf};
use std::sync::Mutex;

use tauri::{AppHandle, DragDropEvent, Emitter, Manager, State, WindowEvent};
use tauri_plugin_fs::FsExt;

/// Evento que pede ao front para abrir um documento pelo caminho.
const OPEN_FILE_EVENT: &str = "zendex://open-file";

/// Extensões que o ZendeX abre: documentos e código da Fase 2
/// (espelha o registro em src/lib/languages.ts).
const SUPPORTED_EXTENSIONS: [&str; 48] = [
    "md", "markdown", "mdx", "tex", "latex", "sty", "cls", "bib", "html",
    "htm", "css", "scss", "less", "js", "mjs", "cjs", "jsx", "ts", "mts",
    "cts", "tsx", "py", "pyw", "pyi", "c", "h", "cpp", "cxx", "cc", "c++",
    "hpp", "hh", "hxx", "cs", "csx", "java", "rs", "json", "jsonc", "xml",
    "svg", "xhtml", "sql", "php", "go", "txt", "text", "log",
];

/// Arquivo recebido na abertura do processo, aguardando o front.
#[derive(Default)]
struct PendingFile(Mutex<Option<String>>);

fn is_supported_document(path: &Path) -> bool {
    path.extension()
        .and_then(|ext| ext.to_str())
        .map(|ext| {
            SUPPORTED_EXTENSIONS
                .iter()
                .any(|supported| supported.eq_ignore_ascii_case(ext))
        })
        .unwrap_or(false)
}

/// Primeiro argumento que é um documento suportado e existe no disco.
/// Ignora flags (`--algo`) e o próprio executável (argv[0] já vem fora).
fn document_from_args<I: IntoIterator<Item = String>>(args: I) -> Option<PathBuf> {
    args.into_iter()
        .filter(|arg| !arg.starts_with('-'))
        .map(PathBuf::from)
        .find(|path| is_supported_document(path) && path.is_file())
}

/// Libera exatamente este arquivo no escopo do plugin fs e avisa o front.
fn request_open(app: &AppHandle, path: &Path) {
    if !is_supported_document(path) {
        return;
    }
    // Sem isto, o readTextFile do front seria recusado pelo escopo: o
    // caminho não veio de um diálogo. A liberação é só para este arquivo.
    let _ = app.fs_scope().allow_file(path);
    let _ = app.emit(OPEN_FILE_EVENT, path.to_string_lossy().to_string());
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.set_focus();
    }
}

/// Front chama ao iniciar para pegar o arquivo do duplo clique inicial.
#[tauri::command]
fn take_pending_file(state: State<'_, PendingFile>) -> Option<String> {
    state.0.lock().ok().and_then(|mut pending| pending.take())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Arquivo da associação/linha de comando na primeira abertura: fica
    // guardado até o front pedir, porque o evento se perderia antes de a
    // interface registrar o ouvinte.
    let initial_document = document_from_args(std::env::args().skip(1));

    let mut builder = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());

    // Instância única (desktop): a segunda abertura não cria outra
    // janela; entrega o arquivo para a instância que já está rodando.
    #[cfg(desktop)]
    {
        builder = builder.plugin(tauri_plugin_single_instance::init(
            |app, argv, _cwd| {
                if let Some(path) = document_from_args(argv.into_iter().skip(1)) {
                    request_open(app, &path);
                } else if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_focus();
                }
            },
        ));
    }

    builder
        .manage(PendingFile(Mutex::new(
            initial_document
                .as_ref()
                .map(|path| path.to_string_lossy().to_string()),
        )))
        .invoke_handler(tauri::generate_handler![take_pending_file])
        .setup(move |app| {
            // Mesmo cuidado do request_open: liberar só o arquivo inicial
            // no escopo do fs para o front conseguir lê-lo.
            if let Some(path) = &initial_document {
                let _ = app.handle().fs_scope().allow_file(path);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Arrastar-e-soltar: abre o primeiro documento suportado.
            if let WindowEvent::DragDrop(DragDropEvent::Drop { paths, .. }) = event {
                if let Some(path) = paths.iter().find(|path| is_supported_document(path)) {
                    request_open(window.app_handle(), path);
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("erro ao iniciar o ZendeX Editor");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconhece_extensoes_suportadas() {
        assert!(is_supported_document(Path::new("aula.md")));
        assert!(is_supported_document(Path::new("C:/docs/Artigo.TEX")));
        assert!(is_supported_document(Path::new("notas.markdown")));
        assert!(is_supported_document(Path::new("rascunho.txt")));
        assert!(is_supported_document(Path::new("aula.py")));
        assert!(is_supported_document(Path::new("Programa.CS")));
        assert!(is_supported_document(Path::new("pagina.html")));
        assert!(is_supported_document(Path::new("main.rs")));
        assert!(!is_supported_document(Path::new("foto.png")));
        assert!(!is_supported_document(Path::new("programa.exe")));
        assert!(!is_supported_document(Path::new("sem-extensao")));
    }

    #[test]
    fn ignora_flags_e_arquivos_inexistentes() {
        let args = vec![
            "--alguma-flag".to_string(),
            "nao-existe.md".to_string(),
            "tambem-nao.tex".to_string(),
        ];
        assert_eq!(document_from_args(args), None);
    }
}
