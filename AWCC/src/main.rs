mod backend_macos;
mod controller;
mod device;
mod mac;
mod protocol;

fn main() {
    mac::run();
}

#[cfg(test)]
mod model_tests;
