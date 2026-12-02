fn main() {
    let squares: Vec<i32> = (1..=4).map(|n| n * n).collect();
    println!("sum={}", squares.iter().sum::<i32>());
}
