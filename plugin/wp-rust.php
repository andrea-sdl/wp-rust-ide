<?php
/**
 * Plugin Name: WordPress Rust IDE
 * Description: Made for fun. Compile a Rust program to a native Linux or Apple Silicon executable in the browser.
 * License: MIT
 * License URI: https://opensource.org/license/mit/
 * Version: 0.4.0
 */
namespace WordPressRust;

defined( 'ABSPATH' ) || exit;

add_action( 'admin_menu', function () {
    $page = add_management_page( 'Rust IDE', 'Rust IDE', 'manage_options', 'wp-rust', __NAMESPACE__ . '\\render' );
    add_action( 'load-' . $page, function () {
        header( 'Document-Isolation-Policy: isolate-and-credentialless' );
        header( 'Cross-Origin-Opener-Policy: same-origin' );
        header( 'Cross-Origin-Embedder-Policy: require-corp' );
        wp_enqueue_style( 'wp-rust', plugins_url( 'admin.css', __FILE__ ), array( 'wp-components' ), '0.4.0' );
        wp_enqueue_script( 'wp-rust', plugins_url( 'admin.js', __FILE__ ), array( 'wp-element', 'wp-components' ), '0.4.0', true );
    } );
} );

function render() {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'Administrator access required.' );
    }
    $worker = plugins_url( 'runtime/build-worker.js', __FILE__ );
    if ( defined( 'WP_RUST_PLAYGROUND_ASSETS' ) && WP_RUST_PLAYGROUND_ASSETS ) {
        $worker = add_query_arg( 'playground-assets', '1', $worker );
    }
    ?>
    <div id="wp-rust" data-owner="<?php echo esc_attr( get_current_blog_id() . '-' . get_current_user_id() ); ?>" data-folders="<?php echo esc_url( rest_url( 'wp-rust/v1/folders' ) ); ?>" data-nonce="<?php echo esc_attr( wp_create_nonce( 'wp_rest' ) ); ?>" data-worker="<?php echo esc_url( $worker ); ?>"></div>
    <?php
}

function project_permission() {
    return current_user_can( is_multisite() ? 'manage_network_options' : 'manage_options' );
}

function project_fail( $message, $status ) {
    return new \WP_Error( 'rust_folder_error', $message, array( 'status' => $status ) );
}

function folder_name_valid( $name ) {
    return is_string( $name ) && preg_match( '/\A[a-zA-Z0-9_-][a-zA-Z0-9_. -]{0,79}\z/', $name ) && rtrim( $name, ' .' ) === $name;
}

function source_path_valid( $path ) {
    return is_string( $path ) && strlen( $path ) <= 240
        && preg_match( '~\A(?:[\w-][\w.-]*/)*(?:[\w-][\w.-]*\.rs|Cargo\.toml)\z~D', $path )
        && ! array_intersect( array( 'target', 'node_modules' ), explode( '/', $path ) );
}

// Only enumerate ordinary files. Hosts must reserve this directory for trusted project authors.
function read_sources( $fs, $base, $prefix, &$files, &$size ) {
    $entries = $fs->dirlist( $base, false, false );
    if ( false === $entries ) {
        return project_fail( 'Could not read the server folder.', 403 );
    }
    foreach ( $entries as $name => $entry ) {
        $path = $prefix . $name;
        $full = $base . '/' . $name;
        if ( strlen( $path ) > 240 || ! preg_match( '/\A[\w-][\w.-]*\z/', $name ) || in_array( $name, array( 'node_modules', 'target' ), true ) || is_link( $full ) ) {
            continue;
        }
        if ( 'd' === $entry['type'] ) {
            $result = read_sources( $fs, $full, $path . '/', $files, $size );
            if ( is_wp_error( $result ) ) {
                return $result;
            }
        } elseif ( source_path_valid( $path ) && is_file( $full ) ) {
            $size += $fs->size( $full );
            if ( $size > 8 * MB_IN_BYTES || count( $files ) >= 512 ) {
                return project_fail( 'Server folders support up to 512 source files and 8 MiB.', 413 );
            }
            $text = $fs->get_contents( $full );
            if ( false === $text || ! preg_match( '//u', $text ) ) {
                return project_fail( 'Could not read UTF-8 source in this folder.', 422 );
            }
            $files[ $path ] = $text;
        }
    }
}

function folder_request( $request ) {
    if ( ! defined( 'WP_RUST_PROJECTS_DIR' ) || ! is_dir( WP_RUST_PROJECTS_DIR ) ) {
        return project_fail( 'Configure WP_RUST_PROJECTS_DIR as a private project directory in wp-config.php.', 503 );
    }
    $root = realpath( WP_RUST_PROJECTS_DIR );
    if ( ! $root || dirname( $root ) === $root ) {
        return project_fail( 'Choose a dedicated project directory.', 503 );
    }
    $public_roots = array( ABSPATH, isset( $_SERVER['DOCUMENT_ROOT'] ) ? $_SERVER['DOCUMENT_ROOT'] : '' );
    foreach ( $public_roots as $public ) {
        if ( ! $public || ! realpath( $public ) ) {
            continue;
        }
        $web_path = trailingslashit( realpath( $public ) );
        $project_path = trailingslashit( $root );
        if ( 0 === strpos( $project_path, $web_path ) || 0 === strpos( $web_path, $project_path ) ) {
            return project_fail( 'Choose a private project directory outside the web root.', 503 );
        }
    }
    require_once ABSPATH . 'wp-admin/includes/file.php';
    if ( 'direct' !== get_filesystem_method( array(), $root ) || ! WP_Filesystem( false, $root ) ) {
        return project_fail( 'This project directory requires direct WordPress filesystem access.', 503 );
    }
    global $wp_filesystem;
    $name = $request->get_param( 'folder' );
    if ( null === $name && 'GET' === $request->get_method() ) {
        $entries = $wp_filesystem->dirlist( $root, false, false );
        if ( false === $entries ) {
            return project_fail( 'Could not list the server folders.', 403 );
        }
        $names = array();
        foreach ( $entries as $item => $entry ) {
            if ( 'd' === $entry['type'] && folder_name_valid( (string) $item ) && ! is_link( $root . '/' . $item ) ) {
                $names[] = (string) $item;
            }
        }
        sort( $names, SORT_STRING );
        return array( 'folders' => $names );
    }
    if ( ! folder_name_valid( $name ) ) {
        return project_fail( 'Invalid server folder name.', 400 );
    }
    $dir = $root . '/' . $name;
    if ( is_link( $dir ) || ( file_exists( $dir ) && ! is_dir( $dir ) ) ) {
        return project_fail( 'Select a regular project folder.', 400 );
    }
    // Serialize cooperating readers and writers across PHP requests.
    $lock = fopen( $root . '/.wp-rust.lock', 'c' );
    if ( ! $lock || ! flock( $lock, LOCK_EX ) ) {
        return project_fail( 'Could not lock the project directory.', 503 );
    }
    try {
        $current = array();
        $size = 0;
        $exists = is_dir( $dir );
        if ( $exists ) {
            $read = read_sources( $wp_filesystem, $dir, '', $current, $size );
            if ( is_wp_error( $read ) ) {
                return $read;
            }
        }
        ksort( $current, SORT_STRING );
        $revision = hash( 'sha256', serialize( $current ) );
        if ( 'GET' === $request->get_method() ) {
            if ( ! $exists ) {
                return project_fail( 'The server folder no longer exists.', 404 );
            }
            return array( 'files' => (object) $current, 'revision' => $revision );
        }
        return save_sources( $wp_filesystem, $dir, $current, $exists ? $revision : '', $request );
    } finally {
        fclose( $lock );
    }
}

function save_sources( $wp_filesystem, $dir, $current, $revision, $request ) {
    $files = $request->get_param( 'files' );
    if ( ! is_array( $files ) || ! $files || count( $files ) > 512 ) {
        return project_fail( 'Send between 1 and 512 source files.', 400 );
    }
    $size = 0;
    foreach ( $files as $path => $text ) {
        if ( ! source_path_valid( $path ) || ! is_string( $text ) ) {
            return project_fail( 'Invalid source file.', 400 );
        }
        $size += strlen( $text );
        $target = $dir;
        foreach ( explode( '/', $path ) as $part ) {
            $target .= '/' . $part;
            if ( is_link( $target ) ) {
                return project_fail( 'Symbolic links cannot be edited.', 400 );
            }
        }
    }
    if ( $size > 8 * MB_IN_BYTES ) {
        return project_fail( 'This folder exceeds 8 MiB.', 413 );
    }
    if ( $revision !== $request->get_param( 'revision' ) || array_diff_key( $current, $files ) ) {
        return project_fail( 'The server folder changed. Reopen it to get the latest files. Your browser draft is saved.', 409 );
    }
    return write_sources( $wp_filesystem, $dir, $current, $files );
}

function write_sources( $wp_filesystem, $dir, $current, $files ) {
    $staged = array();
    try {
        foreach ( $files as $path => $text ) {
            if ( isset( $current[ $path ] ) && $current[ $path ] === $text ) {
                continue;
            }
            $target = $dir . '/' . $path;
            if ( ! wp_mkdir_p( dirname( $target ) ) ) {
                return project_fail( 'Could not create the server folder.', 500 );
            }
            $tmp = wp_tempnam( basename( $target ), dirname( $target ) );
            $mode = isset( $current[ $path ] ) ? ( fileperms( $target ) & 0777 ) : 0600;
            if ( ! $tmp || ! $wp_filesystem->put_contents( $tmp, $text, $mode ) ) {
                if ( $tmp ) {
                    $wp_filesystem->delete( $tmp );
                }
                return project_fail( 'Could not stage source files for saving.', 500 );
            }
            $staged[ $target ] = $tmp;
        }
        foreach ( $staged as $target => $tmp ) {
            if ( ! rename( $tmp, $target ) ) {
                return project_fail( 'Save interrupted. Reopen the folder to check saved files.', 500 );
            }
            unset( $staged[ $target ] );
        }
    } finally {
        foreach ( $staged as $tmp ) {
            $wp_filesystem->delete( $tmp );
        }
    }
    ksort( $files, SORT_STRING );
    return array( 'revision' => hash( 'sha256', serialize( $files ) ) );
}

add_action( 'rest_api_init', function () {
    register_rest_route( 'wp-rust/v1', '/folders', array(
        'methods' => array( 'GET', 'POST' ),
        'permission_callback' => __NAMESPACE__ . '\\project_permission',
        'callback' => __NAMESPACE__ . '\\folder_request',
        'args' => array( 'folder' => array( 'type' => 'string', 'validate_callback' => __NAMESPACE__ . '\\folder_name_valid' ) ),
    ) );
} );
