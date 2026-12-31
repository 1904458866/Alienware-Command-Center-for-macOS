use std::{env, fs, path::PathBuf, process::Command};

fn bundle_ui() {
    let mut art = String::new();
    for file in [
        "mouse", "aw310m", "aw510m", "aw320m", "aw620m", "aw720m", "pro",
    ] {
        let svg = fs::read_to_string(format!("macos/ui/{file}.svg"))
            .unwrap()
            .replace("href=\"asset:", "data-src=\"asset:");
        let prefix = if file == "mouse" {
            String::new()
        } else {
            format!("{file}_")
        };
        art.push_str("<template class=\"mouse\">");
        art.push_str(&svg);
        for variant in ["", "_white"] {
            let thumb = format!("{prefix}top{variant}_thumb.png");
            if std::path::Path::new("macos/assets").join(&thumb).is_file() {
                art.push_str(&format!(
                    r#"<img class="thumb{variant}" src="asset:{thumb}" alt="">"#
                ));
            }
        }
        art.push_str("</template>");
    }
    let mut html = include_str!("macos/ui/index.html")
        .replace("/* STYLE */", include_str!("macos/ui/style.css"))
        .replace("<!-- MOUSE -->", &art)
        .replace("<!-- ICONS -->", include_str!("macos/ui/icons.svg"))
        .replace(
            "/* MODEL */",
            concat!(
                include_str!("macos/ui/en.js"),
                "\n",
                include_str!("macos/ui/model.js")
            ),
        )
        .replace(
            "/* APP */",
            concat!(
                include_str!("macos/ui/app.js"),
                "\n",
                include_str!("macos/ui/lighting.js"),
                "\n",
                include_str!("macos/ui/keys.js"),
                "\n",
                include_str!("macos/ui/settings.js"),
                "\n",
                include_str!("macos/ui/testing.js"),
                "\n",
                include_str!("macos/ui/pages.js"),
                "\n",
                "start();"
            ),
        );
    let output = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("ui");
    fs::create_dir_all(output.join("assets")).unwrap();
    for asset in fs::read_dir("macos/assets").unwrap() {
        let path = asset.unwrap().path();
        if !matches!(
            path.extension().and_then(|ext| ext.to_str()),
            Some("png" | "ttf")
        ) {
            continue;
        }
        let name = path.file_name().unwrap().to_str().unwrap();
        let token = format!("asset:{name}");
        if html.contains(&token) {
            fs::copy(&path, output.join("assets").join(name)).unwrap();
            html = html.replace(&token, &format!("assets/{name}"));
        }
    }
    fs::write(output.join("index.html"), html).unwrap();
}

fn main() {
    println!("cargo:rerun-if-changed=macos");
    bundle_ui();
    let arch = match env::var("CARGO_CFG_TARGET_ARCH").unwrap().as_str() {
        "aarch64" => "arm64",
        "x86_64" => "x86_64",
        other => panic!("不支持的 macOS 架构 {other}"),
    };
    let object = PathBuf::from(env::var_os("OUT_DIR").unwrap()).join("App.o");
    let mut swift = Command::new("xcrun");
    swift
        .args([
            "swiftc",
            "-parse-as-library",
            "-whole-module-optimization",
            "-target",
            &format!("{arch}-apple-macos11.0"),
            "-emit-object",
            "macos/App.swift",
            "macos/BackgroundMonitor.swift",
            "macos/Language.swift",
            "macos/Reports.swift",
            "macos/Toolbar.swift",
            "macos/System.swift",
            "-o",
        ])
        .arg(&object);
    if env::var("PROFILE").unwrap() == "release" {
        swift.arg("-O");
    }
    assert!(
        swift.status().expect("需要安装 Xcode 命令行工具").success(),
        "macOS 界面编译失败"
    );
    let sdk = Command::new("xcrun")
        .arg("--show-sdk-path")
        .output()
        .unwrap();
    let sdk = String::from_utf8(sdk.stdout).unwrap();
    let swiftc = Command::new("xcrun")
        .args(["--find", "swiftc"])
        .output()
        .unwrap();
    let path = PathBuf::from(String::from_utf8(swiftc.stdout).unwrap().trim());
    let runtime = path
        .parent()
        .unwrap()
        .parent()
        .unwrap()
        .join("lib/swift/macosx");
    println!("cargo:rustc-link-arg-bin=awcc=-L{}", runtime.display());
    println!("cargo:rustc-link-arg-bin=awcc={}", object.display());
    println!(
        "cargo:rustc-link-arg-bin=awcc=-L{}/usr/lib/swift",
        sdk.trim()
    );
    println!("cargo:rustc-link-arg-bin=awcc=-Wl,-rpath,/usr/lib/swift");
}
